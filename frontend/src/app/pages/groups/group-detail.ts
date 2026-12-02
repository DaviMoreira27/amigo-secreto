import { DatePipe, isPlatformBrowser } from '@angular/common';
import { Component, PLATFORM_ID, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { GroupDetail } from '../../core/models';
import { OrgApi, errorMessage, formatBRL } from '../../core/org-api';

@Component({
  selector: 'app-group-detail',
  imports: [RouterLink, DatePipe],
  template: `
    <section class="stack">
      <a routerLink="/grupos">&larr; Meus grupos</a>
      @if (error()) {
        <p class="error">{{ error() }}</p>
      }
      @if (group(); as g) {
        <div class="card stack">
          <h1>{{ g.name }}</h1>
          <p>Limite: {{ brl(g.giftLimitCents) }}</p>
          @if (g.eventDate) {
            <p>Data: {{ g.eventDate | date: 'dd/MM/yyyy' : 'UTC' }}</p>
          }
          <span class="badge">Sorteio realizado</span>
        </div>

        <div class="card stack">
          <h3>Link de convite</h3>
          <p class="muted">Envie este link para todos os participantes.</p>
          <div class="row">
            <input readonly [value]="inviteLink()" />
            <button class="btn btn-primary" type="button" (click)="copy()" [disabled]="!inviteLink()">
              {{ copied() ? 'Copiado!' : 'Copiar' }}
            </button>
          </div>
        </div>

        <div class="card stack">
          <h3>Participantes ({{ g.accessedCount }}/{{ g.participantCount }} acessaram)</h3>
          <table>
            <thead>
              <tr>
                <th>Nome</th>
                <th>Acessou?</th>
                <th>PIN definido</th>
                <th>Desejos</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (p of g.participants; track p.id) {
                <tr>
                  <td>{{ p.name }}</td>
                  <td>{{ p.firstAccessAt ? (p.firstAccessAt | date: 'dd/MM/yyyy HH:mm') : 'Não' }}</td>
                  <td>{{ p.hasPin ? 'Sim' : 'Não' }}</td>
                  <td>{{ p.wishCount }}</td>
                  <td>
                    <button class="btn" type="button" (click)="resetPin(p.id)" [disabled]="!p.hasPin">
                      Resetar PIN
                    </button>
                    @if (rowMsg()[p.id]; as m) {
                      <small class="muted">{{ m }}</small>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <div class="card stack">
          @if (!confirmDelete()) {
            <button class="btn btn-danger" type="button" (click)="confirmDelete.set(true)">Excluir grupo</button>
          } @else {
            <p>Tem certeza? Esta ação não pode ser desfeita.</p>
            <div class="row">
              <button class="btn btn-danger" type="button" (click)="remove()" [disabled]="deleting()">
                Excluir de vez
              </button>
              <button class="btn" type="button" (click)="confirmDelete.set(false)">Cancelar</button>
            </div>
          }
        </div>
      } @else if (!error()) {
        <p class="muted">Carregando...</p>
      }
    </section>
  `,
  styles: `
    table { width: 100%; border-collapse: collapse; }
    th, td { text-align: left; padding: 0.4rem; border-bottom: 1px solid #0001; }
    input[readonly] { flex: 1; min-width: 0; }
  `,
})
export class GroupDetailPage {
  id = input.required<string>();
  private api = inject(OrgApi);
  private router = inject(Router);
  private isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  group = signal<GroupDetail | null>(null);
  error = signal('');
  copied = signal(false);
  confirmDelete = signal(false);
  deleting = signal(false);
  rowMsg = signal<Record<string, string>>({});
  brl = formatBRL;

  inviteLink = computed(() => {
    const g = this.group();
    if (!g || !this.isBrowser) return '';
    return `${location.origin}/g/${g.inviteToken}`;
  });

  constructor() {
    effect(() => this.load(this.id()));
  }

  load(id: string) {
    this.api.getGroup(id).subscribe({
      next: (g) => {
        this.group.set(g);
        this.error.set('');
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  copy() {
    navigator.clipboard.writeText(this.inviteLink()).then(() => {
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    });
  }

  resetPin(pid: string) {
    this.api.resetPin(this.id(), pid).subscribe({
      next: () => {
        this.rowMsg.update((m) => ({ ...m, [pid]: 'PIN resetado' }));
        this.load(this.id());
      },
      error: (e) => this.rowMsg.update((m) => ({ ...m, [pid]: errorMessage(e) })),
    });
  }

  remove() {
    this.deleting.set(true);
    this.api.deleteGroup(this.id()).subscribe({
      next: () => this.router.navigate(['/grupos']),
      error: (e) => {
        this.error.set(errorMessage(e));
        this.deleting.set(false);
      },
    });
  }
}
