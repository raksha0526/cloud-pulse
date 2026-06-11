import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  Component,
  OnInit,
  AfterViewInit,
  OnDestroy,
  NgZone,
  ViewChild,
  ElementRef
} from '@angular/core';

import { Chart } from 'chart.js/auto';
import { io } from 'socket.io-client';

import { HttpClient, HttpClientModule } from '@angular/common/http';

import {
  MatSnackBar,
  MatSnackBarModule
} from '@angular/material/snack-bar';

import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatListModule } from '@angular/material/list';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    HttpClientModule,
    MatButtonModule,
    MatSidenavModule,
    MatToolbarModule,
    MatListModule,
    MatCardModule,
    FormsModule,
    MatSnackBarModule
  ],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.css']
})
export class DashboardComponent implements OnInit, AfterViewInit, OnDestroy {

  activeTab = 'dashboard';

  @ViewChild('cpuChartCanvas')
  cpuChartCanvas!: ElementRef;


  @ViewChild('detailsCpuCanvas')
detailsCpuCanvas!: ElementRef;

@ViewChild('detailsRamCanvas')
detailsRamCanvas!: ElementRef;

  socket = io('http://localhost:5000');
  cpuChart!: Chart<'line'>;

  detailsCpuChart: any;
  detailsRamChart: any;
  cpu = 0;
  ram = 0;
  uptime = 0;

  status: 'HEALTHY' | 'WARNING' | 'CRITICAL' = 'HEALTHY';

  servers: any[] = [];

containerHistory: {
  [key: string]: {
    cpu: number[];
    ram: number[];
  };
} = {};

  alerts: string[] = [];

  totalContainers = 0;
  runningContainers = 0;
  stoppedContainers = 0;
  criticalAlerts = 0;

  logs = '';
  selectedContainer = '';
  searchText = '';

  showDetails = false;
  containerDetails: any = null;

 isDarkMode = true;

  constructor(
    private ngZone: NgZone,
    private snackBar: MatSnackBar,
    private http: HttpClient
  ) {}

  /**
   * FIXES THE TEMPLATE ERROR
   * This computed property handles text filtering cleanly outside the HTML template.
   */
  get filteredServers(): any[] {
    if (!this.searchText || !this.searchText.trim()) {
      return this.servers;
    }
    const searchLower = this.searchText.toLowerCase();
    return this.servers.filter(server => 
      server.name && server.name.toLowerCase().includes(searchLower)
    );
  }

  ngAfterViewInit(): void {
    this.initChart();
  }

  ngOnInit(): void {

  const savedTheme =
    localStorage.getItem('theme');

  if (savedTheme) {
    this.isDarkMode =
      savedTheme === 'dark';
  }

  this.socket.off('metrics');

    const cachedServers = localStorage.getItem('lastServers');
    if (cachedServers) {
      this.servers = JSON.parse(cachedServers);
    }

    this.socket.on('metrics', (data: any[]) => {
      this.ngZone.run(() => {
        this.servers = data;

        localStorage.setItem(
          'lastServers',
          JSON.stringify(data)
        );

        this.totalContainers = data.length;

        this.runningContainers = data.filter(
          s => s.status?.toLowerCase() === 'running'
        ).length;

        this.stoppedContainers = this.totalContainers - this.runningContainers;

        this.criticalAlerts = data.filter(
          s => Number(s.cpu) > 80 || Number(s.ram) > 85
        ).length;

        data.forEach(server => {
const id = server.id || server.Id;

if (!this.containerHistory[id]) {
  this.containerHistory[id] = {
    cpu: [],
    ram: []
  };
}

this.containerHistory[id].cpu.push(
  Number(server.cpu)
);

this.containerHistory[id].ram.push(
  Number(server.ram)
);

if (this.containerHistory[id].cpu.length > 30) {
  this.containerHistory[id].cpu.shift();
}

if (this.containerHistory[id].ram.length > 30) {
  this.containerHistory[id].ram.shift();
}


          if (Number(server.cpu) > 80) {
            this.addAlert(`🚨 ${server.name} CPU critical (${server.cpu}%)`);
          }
          if (Number(server.ram) > 85) {
            this.addAlert(`⚠ ${server.name} RAM critical (${server.ram}%)`);
          }
        });

        if (!data.length) return;

        const firstServer = data[0];
        this.cpu = Number(firstServer.cpu);
        this.ram = Number(firstServer.ram);
        this.uptime++;

        this.updateStatus(data);

        // --- CHART PERFORMANCE FIX ---
        // Instead of generating new arrays and spread operators on every WebSocket tick 
        // (which kills browser memory), we directly push and shift the chart arrays.
        if (!this.cpuChart) return;

        const currentTime = new Date().toLocaleTimeString();
        
        const labels = this.cpuChart.data.labels || [];
        const cpuData = this.cpuChart.data.datasets[0].data as number[];
        const ramData = this.cpuChart.data.datasets[1].data as number[];

        labels.push(currentTime);
        cpuData.push(Number(firstServer.cpu));
        ramData.push(Number(firstServer.ram));

        if (labels.length > 10) {
          labels.shift();
          cpuData.shift();
          ramData.shift();
        }

        this.cpuChart.update();
      });
    });
  }

  initChart(): void {
    this.cpuChart = new Chart(
      this.cpuChartCanvas.nativeElement,
      {
        type: 'line',
        data: {
          labels: [],
          datasets: [
            {
              label: 'CPU %',
              data: [],
              borderColor: '#ef4444',
              backgroundColor: 'rgba(239,68,68,0.1)',
              tension: 0.3,
              fill: true
            },
            {
              label: 'RAM %',
              data: [],
              borderColor: '#3b82f6',
              backgroundColor: 'rgba(59,130,246,0.1)',
              tension: 0.3,
              fill: true
            }
          ]
        },
        options: {
          responsive: true,
          animation: false,
          plugins: {
            legend: {
              labels: { color: '#e2e8f0' }
            }
          },
          scales: {
            x: {
              grid: { color: 'rgba(255,255,255,0.1)' },
              ticks: { color: '#94a3b8' }
            },
            y: {
              min: 0,
              max: 100,
              grid: { color: 'rgba(255,255,255,0.1)' },
              ticks: { color: '#94a3b8' }
            }
          }
        }
      }
    );
  }

  updateStatus(servers: any[]): void {
    const isCritical = servers.some(
      s => Number(s.cpu) > 80 || Number(s.ram) > 85
    );

    const isWarning = servers.some(
      s => Number(s.cpu) > 60 || Number(s.ram) > 70
    );

    if (isCritical) {
      this.status = 'CRITICAL';
    } else if (isWarning) {
      this.status = 'WARNING';
    } else {
      this.status = 'HEALTHY';
    }
  }

  viewLogs(containerName: string): void {
    this.activeTab = 'logs';
    this.selectedContainer = containerName;
    this.logs = 'Loading logs...';

    this.http
      .get<any>(`http://localhost:5000/logs/${containerName}`)
      .subscribe({
        next: (res) => {
          let cleanedLogs = res.logs || 'No logs available.';
          cleanedLogs = cleanedLogs.replace(/\u001b\[[0-9;]*m/g, '');
          cleanedLogs = cleanedLogs.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F]/g, '');
          this.logs = cleanedLogs;
        },
        error: err => {
          console.error(err);
          this.logs = 'Failed to load logs.';
        }
      });
  }


     viewDetails(id: string): void {

     this.http
    .get(`http://localhost:5000/container/${id}/details`)
    .subscribe({
      next: (data: any) => {

        this.containerDetails = data;

        this.showDetails = true;

setTimeout(() => {
  this.createDetailsCharts(id);
}, 200);
      },
      error: (err) => {
        console.error(err);

        this.snackBar.open(
          'Failed to load container details',
          'Close',
          { duration: 3000 }
        );
      }
    });
}

createDetailsCharts(id: string): void {

  const history =
    this.containerHistory[id];

  if (!history) return;

  if (this.detailsCpuChart) {
    this.detailsCpuChart.destroy();
  }

  if (this.detailsRamChart) {
    this.detailsRamChart.destroy();
  }

  this.detailsCpuChart = new Chart(
    this.detailsCpuCanvas.nativeElement,
    {
      type: 'line',
      data: {
        labels: history.cpu.map((_, i) => i + 1),
        datasets: [
          {
            label: 'CPU %',
            data: history.cpu,
            borderColor: '#ef4444'
          }
        ]
      }
    }
  );

  this.detailsRamChart = new Chart(
    this.detailsRamCanvas.nativeElement,
    {
      type: 'line',
      data: {
        labels: history.ram.map((_, i) => i + 1),
        datasets: [
          {
            label: 'RAM %',
            data: history.ram,
            borderColor: '#3b82f6'
          }
        ]
      }
    }
  );

}


  // ==========================================================================
  // ORCHESTRATION ACTIONS
  // ==========================================================================
  startContainer(id: string): void {
    if (!id) return;
    this.snackBar.open('Sending start command...', 'Close', { duration: 1500 });
    
    this.http.post(`http://localhost:5000/container/${id}/start`, {}).subscribe({
      next: () => {
        this.addAlert(`🟩 Started container: ${id.substring(0, 8)}`);
      },
      error: (err) => {
        console.error(err);
        this.addAlert(`❌ Start failed: ${err.error?.error || err.message}`);
      }
    });
  }

  stopContainer(id: string): void {
    if (!id) return;
    this.snackBar.open('Sending stop command...', 'Close', { duration: 1500 });
    
    this.http.post(`http://localhost:5000/container/${id}/stop`, {}).subscribe({
      next: () => {
        this.addAlert(`🟥 Stopped container: ${id.substring(0, 8)}`);
      },
      error: (err) => {
        console.error(err);
        this.addAlert(`❌ Stop failed: ${err.error?.error || err.message}`);
      }
    });
  }

  restartContainer(id: string): void {
    if (!id) return;
    this.snackBar.open('Sending restart command...', 'Close', { duration: 1500 });
    
    this.http.post(`http://localhost:5000/container/${id}/restart`, {}).subscribe({
      next: () => {
        this.addAlert(`🟨 Restarted container: ${id.substring(0, 8)}`);
      },
      error: (err) => {
        console.error(err);
        this.addAlert(`❌ Restart failed: ${err.error?.error || err.message}`);
      }
    });
  }


toggleTheme(): void {

  this.isDarkMode = !this.isDarkMode;

  localStorage.setItem(
    'theme',
    this.isDarkMode ? 'dark' : 'light'
  );

}

  addAlert(message: string): void {
    if (this.alerts.includes(message)) {
      return;
    }

    this.alerts.unshift(message);

    if (this.alerts.length > 5) {
      this.alerts.pop();
    }

    this.snackBar.open(message, 'Close', {
      duration: 3000,
      horizontalPosition: 'right',
      verticalPosition: 'top'
    });
  }

  get formattedUptime(): string {
    const hrs = Math.floor(this.uptime / 3600);
    const mins = Math.floor((this.uptime % 3600) / 60);
    const secs = this.uptime % 60;
    return `${hrs}h ${mins}m ${secs}s`;
  }

  ngOnDestroy(): void {
    this.socket.off('metrics');
    this.socket.disconnect();
    
    // Clean up chart connection to prevent template detach issues
    if (this.cpuChart) {
      this.cpuChart.destroy();
    }
  }
}