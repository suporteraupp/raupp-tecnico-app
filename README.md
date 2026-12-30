# Raupp ERP — App do Técnico

Aplicativo web progressivo (**PWA**) mobile-first voltado para técnicos de campo da **Raupp Soluções em Impressão**, integrado diretamente ao **Supabase** (PostgreSQL, Auth e Realtime).

> Para a documentação técnica e operacional completa (arquitetura, tabelas do banco, chaves offline, PWA e fluxos), consulte [`docs/DOCUMENTACAO_APP.md`](./docs/DOCUMENTACAO_APP.md).

---

## Principais Recursos

- **Gestão de Ordens de Serviço (OS):** Abas *Abertos*, *Em Curso* e *Concluídos*, busca rápida, filtro por cidade, rascunho automático e reabertura de OS.
- **Encerramento em Campo:** Laudo técnico, checklist padronizado, contadores P&B/Color, baixa de peças da maleta, troca de equipamento, assinatura digital em tela sensível ao toque e comprovante via WhatsApp.
- **Rota do Dia (Google Maps):** Seleção e reordenação das paradas ativas para abrir o trajeto multi-paradas direto no GPS.
- **Alertas no Dispositivo:** Monitoramento em tempo real (Realtime + verificação periódica) com notificação nativa no celular, som, vibração, filtro por urgência/cidade e botão de teste.
- **Modo Offline Real + Fila de Envio:** Cache automático dos chamados e clientes + fila persistente para iniciar e concluir OS sem internet, com sincronização automática ao reconectar.
- **Maleta Técnica e Remessas:** Controle do estoque volante individual, alertas de estoque mínimo, pedidos de reposição e gestão de remessas de equipamentos em rota.
- **Clientes e Equipamentos:** Consulta de parque instalado, histórico completo por impressora, vinculação e devolução ao estoque.
- **PWA + Tema Claro/Escuro:** Instalável no Android e iOS em tela cheia, atualização automática via Service Worker e suporte completo a Light/Dark mode.

---

## Stack

- **React 19** + **Vite 8** + **vite-plugin-pwa** (Workbox)
- **Supabase JS** (`@supabase/supabase-js`)
- **CSS Vanilla** com variáveis semânticas (Light/Dark) + **FontAwesome 6**
- **Oxlint** para validação de código

---

## Como Executar Localmente

1. **Instale as dependências:**
   ```bash
   npm install
   ```

2. **Configure as variáveis de ambiente** (copie `.env.example` para `.env`):
   ```env
   VITE_SUPABASE_URL=https://seu-projeto.supabase.co
   VITE_SUPABASE_ANON_KEY=sua-chave-anon-publica
   ```

3. **Execute o servidor de desenvolvimento:**
   ```bash
   npm run dev
   ```

4. **Valide lint e gere o build de produção:**
   ```bash
   npm run lint
   npm run build
   ```
