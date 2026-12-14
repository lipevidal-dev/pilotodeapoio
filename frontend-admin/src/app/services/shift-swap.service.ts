import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import type { ShiftSwapRequest } from '../models/api.models';

export interface OfferShiftSwapPayload {
  targetEmployeeId: string;
  year: number;
  month: number;
  /** Dia do solicitante (própria escala). */
  date: string;
  /** Dia do colega (pode ser diferente). */
  targetDate: string;
  dates?: string[];
  targetDates?: string[];
  pairLength?: number;
  requesterShiftCode?: string;
  targetShiftCode?: string;
  notes?: string;
}

export interface OfferSelfShiftSwapPayload {
  year: number;
  month: number;
  sourceDate: string;
  targetDate: string;
  dates?: string[];
  targetDates?: string[];
  pairLength?: number;
  requesterShiftCode?: string;
  targetShiftCode?: string;
  notes?: string;
}

@Injectable({ providedIn: 'root' })
export class ShiftSwapService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  listMine(): Observable<ShiftSwapRequest[]> {
    return this.http.get<ShiftSwapRequest[]>(`${this.base}/portal/shift-swaps`);
  }

  listPendingAdmin(): Observable<ShiftSwapRequest[]> {
    return this.http.get<ShiftSwapRequest[]>(`${this.base}/admin/shift-swaps/pending`);
  }

  listApprovedAdmin(): Observable<ShiftSwapRequest[]> {
    return this.http.get<ShiftSwapRequest[]>(`${this.base}/admin/shift-swaps/approved`);
  }

  offer(payload: OfferShiftSwapPayload): Observable<ShiftSwapRequest> {
    return this.http.post<ShiftSwapRequest>(`${this.base}/portal/shift-swaps/offer`, payload);
  }

  offerSelf(payload: OfferSelfShiftSwapPayload): Observable<ShiftSwapRequest> {
    return this.http.post<ShiftSwapRequest>(`${this.base}/portal/shift-swaps/offer-self`, payload);
  }

  accept(id: string): Observable<ShiftSwapRequest> {
    return this.http.post<ShiftSwapRequest>(`${this.base}/portal/shift-swaps/accept`, { id });
  }

  rejectByTarget(id: string): Observable<ShiftSwapRequest> {
    return this.http.post<ShiftSwapRequest>(`${this.base}/portal/shift-swaps/reject`, { id });
  }

  cancel(id: string): Observable<ShiftSwapRequest> {
    return this.http.post<ShiftSwapRequest>(`${this.base}/portal/shift-swaps/cancel`, { id });
  }

  approve(id: string): Observable<ShiftSwapRequest> {
    return this.http.post<ShiftSwapRequest>(`${this.base}/admin/shift-swaps/approve`, { id });
  }

  rejectByAdmin(id: string): Observable<ShiftSwapRequest> {
    return this.http.post<ShiftSwapRequest>(`${this.base}/admin/shift-swaps/reject`, { id });
  }
}
