import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { GroupSummary } from '../../core/models';
import { OrgApi, errorMessage, formatBRL } from '../../core/org-api';

@Component({
  selector: 'app-group-list',
  imports: [RouterLink, DatePipe],
  template: `
    <section class="stack">
      <div class="row">
        <h1>Meus grupos</h1>
        <a class="btn btn-primary" routerLink="/grupos/novo">Novo grupo</a>
        <button class="btn" type="button" (click)="logout()">Sair</button>
      </div>
      @if (loading()) {
        <p class="muted">Carregando...</p>
      } @else if (error()) {
        <p class="error">{{ error() }}</p>
      } @else if (groups().length === 0) {
        <p class="muted">Você ainda não criou nenhum grupo.</p>
      } @else {
        <div class="grid">
          @for (g of groups(); track g.id) {
            <a class="card stack" [routerLink]="['/grupos', g.id]">
              <h3>{{ g.name }}</h3>
              <span>Limite: {{ brl(g.giftLimitCents) }}</span>
              @if (g.eventDate) {
                <span>Data: {{ g.eventDate | date: 'dd/MM/yyyy' : 'UTC' }}</span>
              }
              <span class="badge">{{ g.accessedCount }}/{{ g.participantCount }} acessaram</span>
            </a>
          }
        </div>
      }
    </section>
  `,
  styles: `a.card { text-decoration: none; color: inherit; }`,
})
export class GroupList {
  private api = inject(OrgApi);
  private router = inject(Router);
  groups = signal<GroupSummary[]>([]);
  loading = signal(true);
  error = signal('');
  brl = formatBRL;

  constructor() {
    this.api.listGroups().subscribe({
      next: (g) => {
        this.groups.set(g);
        this.loading.set(false);
      },
      error: (e) => {
        this.error.set(errorMessage(e));
        this.loading.set(false);
      },
    });
  }

  logout() {
    this.api.logout().subscribe({
      next: () => this.router.navigate(['/']),
      error: () => this.router.navigate(['/']),
    });
  }
}
