import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { OrgApi, errorMessage } from '../../core/org-api';

@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <form class="card stack" [formGroup]="form" (ngSubmit)="submit()">
      <h1>Criar conta</h1>
      <div class="field">
        <label for="email">E-mail</label>
        <input id="email" type="email" formControlName="email" autocomplete="email" />
      </div>
      <div class="field">
        <label for="password">Senha (mínimo 6 caracteres)</label>
        <input id="password" type="password" formControlName="password" autocomplete="new-password" />
      </div>
      @if (error()) {
        <p class="error">{{ error() }}</p>
      }
      <button class="btn btn-primary" type="submit" [disabled]="loading() || form.invalid">
        {{ loading() ? 'Criando...' : 'Criar conta' }}
      </button>
      <p class="muted">Já tem conta? <a routerLink="/login">Entrar</a></p>
    </form>
  `,
})
export class Register {
  private api = inject(OrgApi);
  private router = inject(Router);
  loading = signal(false);
  error = signal('');
  form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  submit() {
    if (this.form.invalid) return;
    const { email, password } = this.form.getRawValue();
    this.loading.set(true);
    this.error.set('');
    this.api.register(email, password).subscribe({
      next: () => this.router.navigate(['/grupos']),
      error: (e) => {
        this.error.set(errorMessage(e));
        this.loading.set(false);
      },
    });
  }
}
