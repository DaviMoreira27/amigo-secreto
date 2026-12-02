import { Component, inject, signal } from '@angular/core';
import { FormArray, FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { OrgApi, errorMessage } from '../../core/org-api';

@Component({
  selector: 'app-group-new',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <form class="card stack" [formGroup]="form" (ngSubmit)="submit()">
      <h1>Novo grupo</h1>
      <div class="field">
        <label for="name">Nome do grupo</label>
        <input id="name" formControlName="name" />
      </div>
      <div class="field">
        <label for="limit">Valor limite do presente (R$)</label>
        <input id="limit" type="number" step="0.01" min="0.01" formControlName="limit" />
      </div>
      <div class="field">
        <label for="eventDate">Data do evento (opcional)</label>
        <input id="eventDate" type="date" formControlName="eventDate" />
      </div>
      <h3>Participantes</h3>
      <div class="stack" formArrayName="participants">
        @for (c of participants.controls; track c; let i = $index) {
          <div class="row">
            <input [formControlName]="i" [placeholder]="'Participante ' + (i + 1)" />
            <button class="btn" type="button" (click)="remove(i)" [disabled]="participants.length <= 3">
              Remover
            </button>
          </div>
        }
      </div>
      <button class="btn" type="button" (click)="add()">Adicionar participante</button>
      @if (duplicates().length) {
        <p class="error">Nomes repetidos: {{ duplicates().join(', ') }}</p>
      }
      @if (error()) {
        <p class="error">{{ error() }}</p>
      }
      <p class="muted">
        O sorteio acontece na criação do grupo e você, como organizador, não verá quem tirou quem.
      </p>
      <div class="row">
        <button class="btn btn-primary" type="submit" [disabled]="loading() || form.invalid">
          {{ loading() ? 'Criando...' : 'Criar grupo e sortear' }}
        </button>
        <a class="btn" routerLink="/grupos">Cancelar</a>
      </div>
    </form>
  `,
})
export class GroupNew {
  private api = inject(OrgApi);
  private router = inject(Router);
  private fb = inject(FormBuilder).nonNullable;
  loading = signal(false);
  error = signal('');
  duplicates = signal<string[]>([]);

  form = this.fb.group({
    name: ['', Validators.required],
    limit: [null as number | null, [Validators.required, Validators.min(0.01)]],
    eventDate: [''],
    participants: this.fb.array([this.newControl(), this.newControl(), this.newControl()]),
  });

  get participants(): FormArray<FormControl<string>> {
    return this.form.controls.participants;
  }

  private newControl() {
    return this.fb.control('', Validators.required);
  }

  add() {
    this.participants.push(this.newControl());
  }

  remove(i: number) {
    if (this.participants.length > 3) this.participants.removeAt(i);
  }

  submit() {
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const names = v.participants.map((n) => n.trim());
    const seen = new Map<string, number>();
    for (const n of names) seen.set(n.toLowerCase(), (seen.get(n.toLowerCase()) ?? 0) + 1);
    const dups = names.filter(
      (n, i) => (seen.get(n.toLowerCase()) ?? 0) > 1 && names.findIndex((m) => m.toLowerCase() === n.toLowerCase()) === i,
    );
    this.duplicates.set(dups);
    if (dups.length) return;

    this.loading.set(true);
    this.error.set('');
    this.api
      .createGroup({
        name: v.name.trim(),
        giftLimitCents: Math.round((v.limit ?? 0) * 100),
        eventDate: v.eventDate || null,
        participants: names,
      })
      .subscribe({
        next: (g) => this.router.navigate(['/grupos', g.id]),
        error: (e) => {
          this.error.set(errorMessage(e));
          this.loading.set(false);
        },
      });
  }
}
