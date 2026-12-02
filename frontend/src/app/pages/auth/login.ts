import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { OrgApi, errorMessage } from '../../core/org-api';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <form class="card stack" [formGroup]="form" (ngSubmit)="submit()">
      <h1>Entrar</h1>
      <div class="field">
        <label for="email">E-mail</label>
        <input id="email" type="email" formControlName="email" autocomplete="email" />
      </div>
      <div class="field">
        <label for="password">Senha</label>
        <input id="password" type="password" formControlName="password" autocomplete="current-password" />
      </div>
      @if (error()) {
        <p class="error">{{ error() }}</p>
      }
      <button class="btn btn-primary" type="submit" [disabled]="loading() || form.invalid">
        {{ loading() ? 'Entrando...' : 'Entrar' }}
      </button>
      <p class="muted">Não tem conta? <a routerLink="/cadastro">Cadastre-se</a></p>
    </form>
  `,
})
export class Login {
  private api = inject(OrgApi);
  private router = inject(Router);
  loading = signal(false);
  error = signal('');
  form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  submit() {
    if (this.form.invalid) return;
    const { email, password } = this.form.getRawValue();
    this.loading.set(true);
    this.error.set('');
    this.api.login(email, password).subscribe({
      next: () => this.router.navigate(['/grupos']),
      error: (e) => {
        this.error.set(errorMessage(e));
        this.loading.set(false);
      },
    });
  }
}
