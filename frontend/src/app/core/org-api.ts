import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { GroupDetail, GroupSummary, Me } from './models';

export interface CreateGroupInput {
  name: string;
  giftLimitCents: number;
  eventDate: string | null;
  participants: string[];
}

@Injectable({ providedIn: 'root' })
export class OrgApi {
  private http = inject(HttpClient);

  register(email: string, password: string): Observable<Me> {
    return this.http.post<Me>('/api/auth/register', { email, password });
  }

  login(email: string, password: string): Observable<Me> {
    return this.http.post<Me>('/api/auth/login', { email, password });
  }

  logout(): Observable<{ ok: true }> {
    return this.http.post<{ ok: true }>('/api/auth/logout', {});
  }

  me(): Observable<Me> {
    return this.http.get<Me>('/api/auth/me');
  }

  listGroups(): Observable<GroupSummary[]> {
    return this.http.get<GroupSummary[]>('/api/groups');
  }

  createGroup(input: CreateGroupInput): Observable<GroupSummary> {
    return this.http.post<GroupSummary>('/api/groups', input);
  }

  getGroup(id: string): Observable<GroupDetail> {
    return this.http.get<GroupDetail>(`/api/groups/${encodeURIComponent(id)}`);
  }

  resetPin(id: string, pid: string): Observable<{ ok: true }> {
    return this.http.post<{ ok: true }>(
      `/api/groups/${encodeURIComponent(id)}/participants/${encodeURIComponent(pid)}/reset-pin`,
      {},
    );
  }

  deleteGroup(id: string): Observable<{ ok: true }> {
    return this.http.delete<{ ok: true }>(`/api/groups/${encodeURIComponent(id)}`);
  }
}

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatBRL(cents: number): string {
  return brl.format(cents / 100);
}

export function errorMessage(err: HttpErrorResponse): string {
  return err?.error?.error ?? 'Erro inesperado';
}
