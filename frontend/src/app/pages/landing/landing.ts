import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-landing',
  imports: [RouterLink],
  template: `
    <section class="stack">
      <h1>Organize seu amigo secreto sem complicação</h1>
      <p class="muted">
        Crie o grupo, adicione os nomes e compartilhe um único link. Cada pessoa descobre quem tirou
        sem que ninguém, nem o organizador, saiba o resultado completo.
      </p>
      <div class="grid">
        <div class="card">
          <h3>Sorteio automático</h3>
          <p class="muted">O sorteio acontece na hora em que o grupo é criado.</p>
        </div>
        <div class="card">
          <h3>Link único</h3>
          <p class="muted">Um só link para o grupo inteiro, fácil de mandar no WhatsApp.</p>
        </div>
        <div class="card">
          <h3>PIN pessoal</h3>
          <p class="muted">Cada participante escolhe um PIN de 4 dígitos para proteger seu resultado.</p>
        </div>
        <div class="card">
          <h3>Lista de 3 desejos</h3>
          <p class="muted">Cada um cadastra até 3 sugestões de presente para quem o tirou.</p>
        </div>
      </div>
      <div class="row">
        <a class="btn btn-primary" routerLink="/cadastro">Criar conta</a>
        <a class="btn" routerLink="/login">Entrar</a>
        <a class="btn" routerLink="/grupos">Meus grupos</a>
      </div>
    </section>
  `,
})
export class Landing {}
