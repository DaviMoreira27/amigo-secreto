import { Component, afterNextRender, computed, inject, input, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { ParticipantApi, errorMessage, formatBRL, formatDate } from '../../core/participant-api';
import { ParticipantView, Wish } from '../../core/models';

type Slot = { description: string; link: string };

@Component({
  selector: 'app-reveal',
  template: `
    @if (view(); as v) {
      <h1>Olá, {{ v.me.name }}</h1>
      <p class="muted">{{ v.groupName }}</p>

      <button type="button" class="card reveal-card" (click)="revealed.set(true)">
        @if (revealed()) {
          <span class="muted">Seu amigo secreto é</span>
          <span class="name">{{ v.receiver.name }}</span>
        } @else {
          <span class="hint">Clique para revelar seu amigo secreto</span>
        }
      </button>
      <p class="muted">
        Valor limite: {{ brl() }}
        @if (v.eventDate) {
          · Data do evento: {{ date() }}
        }
      </p>

      @if (revealed()) {
        <div class="card">
          <h2>Desejos de {{ v.receiver.name }}</h2>
          @if (v.receiver.wishes.length === 0) {
            <p class="muted">{{ v.receiver.name }} ainda não cadastrou desejos.</p>
          } @else {
            <ol>
              @for (w of v.receiver.wishes; track w.position) {
                <li>
                  {{ w.description }}
                  @if (w.link) {
                    <a [href]="w.link" target="_blank" rel="noopener">ver link</a>
                  }
                </li>
              }
            </ol>
          }
        </div>
      }

      <div class="card">
        <h2>Meus desejos (até 3)</h2>
        <form (submit)="save($event)">
          @for (s of wishes(); track $index; let i = $index) {
            <div class="field">
              <label [for]="'d' + i">Desejo {{ i + 1 }}</label>
              <input [id]="'d' + i" maxlength="200" [value]="s.description" (input)="update(i, 'description', $event)" />
            </div>
            <div class="field">
              <label [for]="'l' + i">Link (opcional)</label>
              <input [id]="'l' + i" type="url" [value]="s.link" (input)="update(i, 'link', $event)" />
            </div>
          }
          <div class="row">
            <button class="btn btn-primary" type="submit" [disabled]="saving()">
              {{ saving() ? 'Salvando...' : 'Salvar desejos' }}
            </button>
            @if (saved()) {
              <span class="ok">{{ saved() }}</span>
            }
          </div>
        </form>
      </div>

      @if (error()) {
        <p class="error">{{ error() }}</p>
      }
      <button type="button" class="btn btn-danger" (click)="logout()">Sair</button>
    } @else if (error()) {
      <p class="error">{{ error() }}</p>
    } @else {
      <p class="muted">Carregando...</p>
    }
  `,
  styles: `
    .reveal-card { display: flex; flex-direction: column; align-items: center; gap: .5rem; width: 100%; min-height: 140px; justify-content: center; border: 2px dashed var(--red); cursor: pointer; font: inherit; color: inherit; }
    .hint { font-weight: 600; color: var(--red); }
    .name { font-size: 2rem; font-weight: 700; color: var(--green); }
    .ok { color: var(--green); font-size: .9rem; }
    li { margin-bottom: .35rem; }
    li a { margin-left: .5rem; }
  `,
})
export class Reveal {
  private api = inject(ParticipantApi);
  private router = inject(Router);

  token = input.required<string>();
  view = signal<ParticipantView | null>(null);
  revealed = signal(false);
  wishes = signal<Slot[]>(this.slots([]));
  saving = signal(false);
  saved = signal('');
  error = signal('');

  brl = computed(() => formatBRL(this.view()?.giftLimitCents ?? 0));
  date = computed(() => formatDate(this.view()?.eventDate ?? null));

  constructor() {
    afterNextRender(() => {
      const token = this.token();
      this.api.me(token).subscribe({
        next: (v) => {
          this.view.set(v);
          this.wishes.set(this.slots(v.myWishes));
        },
        error: (e) => {
          if (e instanceof HttpErrorResponse && e.status === 401) {
            this.router.navigate(['/g', token]);
          } else {
            this.error.set(errorMessage(e));
          }
        },
      });
    });
  }

  private slots(ws: Wish[]): Slot[] {
    return [1, 2, 3].map((p) => {
      const w = ws.find((x) => x.position === p);
      return { description: w?.description ?? '', link: w?.link ?? '' };
    });
  }

  update(i: number, key: keyof Slot, ev: Event) {
    const value = (ev.target as HTMLInputElement).value;
    this.wishes.update((arr) => arr.map((s, j) => (j === i ? { ...s, [key]: value } : s)));
    this.saved.set('');
  }

  save(ev: Event) {
    ev.preventDefault();
    if (this.saving()) return;
    this.saving.set(true);
    this.saved.set('');
    this.error.set('');
    const payload = this.wishes()
      .filter((s) => s.description.trim())
      .map((s) => ({ description: s.description.trim(), link: s.link.trim() || null }));
    this.api.saveWishes(this.token(), payload).subscribe({
      next: (r) => {
        this.wishes.set(this.slots(r.wishes));
        this.saved.set('Desejos salvos!');
        this.saving.set(false);
      },
      error: (e) => {
        this.error.set(errorMessage(e));
        this.saving.set(false);
      },
    });
  }

  logout() {
    const token = this.token();
    const go = () => this.router.navigate(['/g', token]);
    this.api.logout(token).subscribe({ next: go, error: go });
  }
}
