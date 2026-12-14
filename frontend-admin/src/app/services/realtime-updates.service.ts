import { Injectable, inject } from '@angular/core';
import { Subject } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

export interface RealtimeUpdate {
  type: 'data.changed';
  payload: { path: string; method: string };
  timestamp: string;
}

export interface RealtimeCursor {
  id: string;
  color: string;
  employeeId: string;
  day: number;
  year: number;
  month: number;
}

@Injectable({ providedIn: 'root' })
export class RealtimeUpdatesService {
  private readonly auth = inject(AuthService);
  private readonly changedSubject = new Subject<RealtimeUpdate>();
  private readonly cursorSubject = new Subject<RealtimeCursor>();
  private readonly cursorClearedSubject = new Subject<string>();
  private socket: WebSocket | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private explicitlyStopped = false;

  readonly changes$ = this.changedSubject.asObservable();
  readonly cursors$ = this.cursorSubject.asObservable();
  readonly cursorsCleared$ = this.cursorClearedSubject.asObservable();

  start(): void {
    this.explicitlyStopped = false;
    if (this.socket?.readyState === WebSocket.OPEN || this.socket?.readyState === WebSocket.CONNECTING) return;
    const token = this.auth.getToken();
    if (!token) return;

    this.socket = new WebSocket(this.url(), ['escala-auth', token]);
    this.socket.onmessage = (message) => this.handleMessage(message.data);
    this.socket.onclose = () => {
      this.socket = null;
      this.scheduleReconnect();
    };
    this.socket.onerror = () => this.socket?.close();
  }

  stop(): void {
    this.explicitlyStopped = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.socket?.close();
    this.socket = null;
  }

  sendCursor(employeeId: string, day: number, year: number, month: number): void {
    if (this.socket?.readyState !== WebSocket.OPEN) return;
    this.socket.send(JSON.stringify({ type: 'cursor.move', employeeId, day, year, month }));
  }

  private url(): string {
    const api = new URL(environment.apiBaseUrl, window.location.origin);
    api.protocol = api.protocol === 'https:' ? 'wss:' : 'ws:';
    api.pathname = `${api.pathname.replace(/\/$/, '')}/ws/admin`;
    return api.toString();
  }

  private handleMessage(raw: unknown): void {
    try {
      const event = JSON.parse(String(raw)) as { type?: string; payload?: unknown; timestamp?: string };
      if (event.type === 'data.changed') {
        this.changedSubject.next(event as RealtimeUpdate);
      } else if (event.type === 'cursor.moved') {
        const cursor = event.payload as Partial<RealtimeCursor>;
        if (typeof cursor.id === 'string' && typeof cursor.employeeId === 'string' && typeof cursor.day === 'number') {
          this.cursorSubject.next(cursor as RealtimeCursor);
        }
      } else if (event.type === 'cursor.cleared') {
        const payload = event.payload as { id?: unknown };
        if (typeof payload.id === 'string') this.cursorClearedSubject.next(payload.id);
      }
    } catch {
      // Uma mensagem inválida não deve derrubar a conexão aberta.
    }
  }

  private scheduleReconnect(): void {
    if (this.explicitlyStopped || this.retryTimer) return;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.start();
    }, 2500);
  }
}
