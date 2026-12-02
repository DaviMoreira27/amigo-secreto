import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ParticipantView, PublicGroup, Wish } from './models';

@Injectable({ providedIn: 'root' })
export class ParticipantApi {
  private http = inject(HttpClient);

  private base(token: string) {
    return `/api/g/${encodeURIComponent(token)}`;
  }

  group(token: string): Observable<PublicGroup> {
    return this.http.get<PublicGroup>(this.base(token));
  }

  enter(token: string, participantId: string, pin: string): Observable<{ ok: true }> {
    return this.http.post<{ ok: true }>(`${this.base(token)}/enter`, { participantId, pin });
  }

  me(token: string): Observable<ParticipantView> {
    return this.http.get<ParticipantView>(`${this.base(token)}/me`);
  }

  saveWishes(
    token: string,
    wishes: { description: string; link?: string | null }[],
  ): Observable<{ wishes: Wish[] }> {
    return this.http.put<{ wishes: Wish[] }>(`${this.base(token)}/me/wishes`, { wishes });
  }

  logout(token: string): Observable<{ ok: true }> {
    return this.http.post<{ ok: true }>(`${this.base(token)}/logout`, {});
  }
}

export function errorMessage(e: unknown): string {
  if (e instanceof HttpErrorResponse) {
    if (e.error && typeof e.error === 'object' && typeof e.error.error === 'string') {
      return e.error.error;
    }
    if (e.status === 423) return 'Acesso bloqueado. Peça ao organizador para resetar seu PIN.';
    if (e.status === 404) return 'Grupo não encontrado.';
    if (e.status === 0) return 'Erro de conexão. Tente novamente.';
  }
  return 'Algo deu errado. Tente novamente.';
}

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatBRL(cents: number): string {
  return brl.format(cents / 100);
}

export function formatDate(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('pt-BR', { timeZone: 'UTC' });
}
