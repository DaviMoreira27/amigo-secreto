import { Component, afterNextRender, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ParticipantApi, errorMessage, formatBRL, formatDate } from '../../core/participant-api';
import { PublicGroup } from '../../core/models';

type Person = { id: string; name: string; hasPin: boolean };

@Component({
  selector: 'app-enter',
  template: `
    @if (loading()) {
      <p class="muted">Carregando...</p>
    } @else if (group(); as g) {
      <div class="card">
        <h1>{{ g.groupName }}</h1>
        <p class="muted">Valor limite: {{ brl() }}</p>
        @if (g.eventDate) {
          <p class="muted">Data do evento: {{ date() }}</p>
        }
      </div>

      <div class="card">
        @if (selected(); as sel) {
          <div class="row head">
            <h2>Olá, {{ sel.name }}</h2>
            <button type="button" class="link" (click)="choose(null)">Não é você? trocar</button>
          </div>
          <form (submit)="submit($event)">
            <div class="field">
              <label for="pin">
                {{ sel.hasPin ? 'Digite seu PIN' : 'Crie um PIN de 4 dígitos (você vai usar para voltar)' }}
              </label>
              <input
                id="pin"
                type="password"
                inputmode="numeric"
                maxlength="4"
                pattern="\\d{4}"
                autocomplete="off"
                [value]="pin()"
                (input)="onPin($event)"
              />
            </div>
            <button class="btn btn-primary" type="submit" [disabled]="!validPin() || busy()">
              {{ busy() ? 'Entrando...' : 'Entrar' }}
            </button>
          </form>
        } @else {
          <h2>Quem é você?</h2>
          <div class="grid">
            @for (p of g.participants; track p.id) {
              <button type="button" class="btn person" (click)="choose(p)">
                <span>{{ p.name }}</span>
                @if (p.hasPin) {
                  <span class="badge">PIN criado</span>
                }
              </button>
            }
          </div>
        }
        @if (error()) {
          <p class="error">{{ error() }}</p>
        }
      </div>
    } @else if (error()) {
      <p class="error">{{ error() }}</p>
    }
  `,
  styles: `
    .head { justify-content: space-between; margin-bottom: .5rem; }
    .head h2 { margin: 0; }
    .link { background: none; border: 0; color: var(--red); cursor: pointer; font: inherit; text-decoration: underline; padding: 0; }
    .person { justify-content: space-between; }
  `,
})
export class Enter {
  private api = inject(ParticipantApi);
  private router = inject(Router);

  token = input.required<string>();
  group = signal<PublicGroup | null>(null);
  selected = signal<Person | null>(null);
  pin = signal('');
  error = signal('');
  loading = signal(true);
  busy = signal(false);

  validPin = computed(() => /^\d{4}$/.test(this.pin()));
  brl = computed(() => formatBRL(this.group()?.giftLimitCents ?? 0));
  date = computed(() => formatDate(this.group()?.eventDate ?? null));

  constructor() {
    afterNextRender(() => this.load());
  }

  private load() {
    const token = this.token();
    this.api.me(token).subscribe({
      next: () => this.router.navigate(['/g', token, 'eu']),
      error: () =>
        this.api.group(token).subscribe({
          next: (g) => {
            this.group.set(g);
            this.loading.set(false);
          },
          error: (e) => {
            this.error.set(errorMessage(e));
            this.loading.set(false);
          },
        }),
    });
  }

  choose(p: Person | null) {
    this.selected.set(p);
    this.pin.set('');
    this.error.set('');
  }

  onPin(ev: Event) {
    const el = ev.target as HTMLInputElement;
    const digits = el.value.replace(/\D/g, '').slice(0, 4);
    el.value = digits;
    this.pin.set(digits);
  }

  submit(ev: Event) {
    ev.preventDefault();
    const sel = this.selected();
    if (!sel || !this.validPin() || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    const token = this.token();
    this.api.enter(token, sel.id, this.pin()).subscribe({
      next: () => this.router.navigate(['/g', token, 'eu']),
      error: (e) => {
        this.error.set(errorMessage(e));
        this.pin.set('');
        this.busy.set(false);
      },
    });
  }
}
