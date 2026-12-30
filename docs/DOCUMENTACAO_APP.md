# Documentação Oficial — Raupp ERP (App do Técnico)

Documentação técnica e operacional do **Raupp ERP — App do Técnico** (`raupp-tecnico-app`), aplicativo web progressivo (PWA) mobile-first desenvolvido para técnicos de campo da **Raupp Soluções em Impressão**, integrado ao **Supabase (PostgreSQL + Auth + Realtime)**.

---

## 1. Visão Geral

O **App do Técnico** centraliza a rotina de atendimento externo dos técnicos de impressão diretamente no celular, funcionando tanto online quanto em áreas com sinal instável ou sem internet.

### Objetivos do Aplicativo
- Consultar, filtrar, buscar e gerenciar **Ordens de Serviço (OS)** em campo.
- Montar a **Rota do Dia** no Google Maps a partir dos chamados ativos.
- Receber **alertas no dispositivo** (notificação nativa, som e vibração) quando novas OS são abertas.
- Coletar **assinatura digital**, **checklist técnico**, **contadores**, **peças aplicadas** e realizar **troca de equipamento** no encerramento da OS.
- Gerenciar a **Maleta Técnica (Estoque Volante)** e **Remessas de Equipamentos**.
- Operar com **Modo Offline real** com cache local e fila automática de sincronização.
- Enviar **comprovante de atendimento via WhatsApp**.

---

## 2. Stack Tecnológico

| Camada | Tecnologia | Versão / Detalhes |
| --- | --- | --- |
| Interface | React | `^19.2.8` |
| Bundler / Dev Server | Vite | `^8.2.0` + `@vitejs/plugin-react` |
| PWA / Service Worker | `vite-plugin-pwa` (Workbox) | `^2.0.0` (`registerType: 'autoUpdate'`) |
| Backend / Banco / Auth | `@supabase/supabase-js` | `^2.112.3` (PostgreSQL, Auth, Realtime, Edge Functions) |
| Estilização | CSS Vanilla (`src/index.css`) | Design System próprio com variáveis semânticas Light/Dark |
| Ícones & Tipografia | FontAwesome 6 + Google Fonts (`Inter`) | Cacheados offline via Workbox |
| Qualidade de Código | Oxlint | `^1.75.0` (`npm run lint`) |

---

## 3. Estrutura do Projeto

```text
raupp-tecnico-app/
├── docs/
│   └── DOCUMENTACAO_APP.md            # Esta documentação
├── public/
│   ├── assets/logo.png                # Logotipo Raupp
│   ├── favicon.svg                    # Favicon vetorial
│   ├── apple-touch-icon.png           # Ícone iOS (180x180)
│   ├── pwa-192x192.png                # Ícone PWA padrão (192x192)
│   ├── pwa-512x512.png                # Ícone PWA alta resolução (512x512)
│   └── pwa-maskable-512x512.png       # Ícone PWA adaptativo Android (maskable)
├── src/
│   ├── components/
│   │   ├── AlertSettingsModal.jsx     # Configuração e teste de alertas no dispositivo
│   │   ├── AssignEquipmentModal.jsx   # Vinculação de equipamento disponível a um cliente
│   │   ├── CityFilter.jsx             # Filtro rápido por cidade com contadores
│   │   ├── ClientList.jsx             # Lista de clientes/parceiros e equipamentos vinculados
│   │   ├── ClosedOsList.jsx           # Lista de OS concluídas com histórico e reabertura
│   │   ├── DayRouteModal.jsx          # Montador de Rota do Dia no Google Maps
│   │   ├── EquipmentHistoryModal.jsx  # Histórico de atendimentos e movimentações da impressora
│   │   ├── EquipmentSwapSection.jsx   # Seção de troca de equipamento durante fechamento de OS
│   │   ├── Header.jsx                 # Cabeçalho (sino de alertas, tema, instalar PWA, atualizar, sair)
│   │   ├── Login.jsx                  # Tela de autenticação Supabase
│   │   ├── OfflineIndicator.jsx       # Barra de status offline / fila pendente de envio
│   │   ├── OfflineQueueModal.jsx      # Gerenciador da fila de ações offline (sincronizar/descartar)
│   │   ├── OsCard.jsx                 # Cartão de OS (Abertos e Em Curso) com ações rápidas
│   │   ├── OsChecklistSection.jsx     # Checklist técnico editável no fechamento
│   │   ├── OsChecklistSummary.jsx     # Resumo visual do checklist preenchido
│   │   ├── PWAInstallButton.jsx       # Botão de instalação PWA (Android prompt + guia iOS)
│   │   ├── RemessasView.jsx           # Tela principal de Remessas / Preparação de Rota
│   │   ├── ReopenOsModal.jsx          # Modal de reabertura de OS concluída (com estorno opcional)
│   │   ├── ReturnEquipmentModal.jsx   # Devolução de equipamento ao estoque (Disponível)
│   │   ├── SignatureModal.jsx         # Bottom Sheet de encerramento da OS (laudo, peças, troca, assinatura)
│   │   ├── TabNav.jsx                 # Barra de navegação inferior mobile + sub-abas de Chamados
│   │   ├── TechMaleta.jsx             # Tela da Maleta Técnica (estoque volante individual)
│   │   ├── Toast.jsx                  # Sistema de avisos flutuantes in-app
│   │   ├── WhatsappReceiptModal.jsx   # Modal de envio/cópia do comprovante via WhatsApp
│   │   ├── maleta/                    # Modais da Maleta (adicionar peça, histórico, solicitar reposição)
│   │   └── remessas/                  # Modais de Remessas (nova remessa, confirmar entrega, cancelar)
│   ├── context/
│   │   ├── AuthContext.jsx            # Contexto global de sessão autenticada
│   │   └── ToastContext.jsx           # Contexto global de notificações Toast
│   ├── domain/
│   │   ├── chamados/
│   │   │   ├── checklistTemplate.js   # Itens padrão do checklist técnico
│   │   │   ├── laudoParser.js         # Formatação/leitura estruturada do laudo técnico
│   │   │   ├── routeBuilder.js        # Construção de endereços e URL multi-paradas do Google Maps
│   │   │   └── statusRules.js         # Normalização de status e regras de ordenação/prioridade
│   │   ├── equipamentos/
│   │   │   └── brandDetector.js       # Detecção de marca, modelo e número de série da impressora
│   │   ├── parceiros/
│   │   │   └── cityExtractor.js       # Extração e normalização de cidades para filtro
│   │   ├── produtos/
│   │   │   └── supplyOrganizer.js     # Agrupamento de peças/suprimentos por marca e modelo
│   │   └── whatsapp/
│   │       └── osSummaryBuilder.js    # Montagem do texto estruturado de comprovante WhatsApp
│   ├── hooks/
│   │   ├── useAuth.js                 # Acesso ao usuário logado e logout
│   │   ├── useChamados.js             # Carga, cache offline, fila de envio e ciclo de vida das OS
│   │   ├── useEstoqueVolante.js       # Métricas e alertas de estoque mínimo da maleta
│   │   ├── useOnlineStatus.js         # Monitoramento de conectividade (`online`/`offline`)
│   │   ├── useOsAlerts.js             # Monitoramento Realtime + polling de novas OS e disparo de alertas
│   │   ├── useOsDraft.js              # Persistência automática de rascunho de fechamento de OS
│   │   ├── usePWAInstall.js           # Captura de `beforeinstallprompt` e detecção iOS/standalone
│   │   ├── useRemessas.js             # Estado e mutações das remessas de equipamentos
│   │   ├── useTheme.js                # Alternância e persistência do tema Light/Dark
│   │   └── useToast.js                # Acesso ao disparador de toasts
│   ├── services/
│   │   ├── notifications/
│   │   │   └── deviceAlertService.js  # Notificação SW/Notification API, som Web Audio e vibração
│   │   ├── offline/
│   │   │   └── offlineStore.js        # Snapshot local de dados e fila persistente de mutações
│   │   └── supabase/
│   │       ├── authService.js         # Login, sessão e perfil do usuário
│   │       ├── chamadosService.js     # CRUD de OS, início, conclusão, reabertura e histórico
│   │       ├── client.js              # Instância única do cliente Supabase
│   │       ├── equipamentosService.js # Consulta, devolução, vinculação e troca de equipamentos
│   │       ├── parceirosService.js    # Consulta de clientes e localizações/filiais
│   │       ├── produtosService.js     # Maleta volante, movimentações e solicitações de reposição
│   │       ├── remessasService.js     # Criação, entrega de itens e cancelamento de remessas
│   │       ├── shared.js              # Utilitários de paginação (`fetchAllPages`) e helpers
│   │       └── whatsappService.js     # Templates, logs e envio via Edge Function ou link `wa.me`
│   ├── App.jsx                        # Orquestrador principal das abas, filtros e modais
│   ├── index.css                      # Tema claro/escuro, layout responsivo e componentes CSS
│   └── main.jsx                       # Ponto de entrada React
├── .env.example                       # Modelo das variáveis de ambiente
├── .oxlintrc.json                     # Configuração do linter Oxlint
├── index.html                         # HTML base, metadados PWA/iOS e fontes
├── package.json                       # Dependências e scripts NPM
└── vite.config.js                     # Configuração Vite + VitePWA (Manifest + Workbox)
```

---

## 4. Módulos e Funcionalidades

### 4.1 Autenticação e Sessão
- Login via **Supabase Auth** (`email` e `senha`) com validação de perfil na tabela `profiles`.
- Sessão persistida automaticamente no dispositivo e monitorada em tempo real (`onAuthStateChange`).
- Botão de **Tema Claro/Escuro** disponível já na tela de login e no cabeçalho principal.

### 4.2 Gestão de Ordens de Serviço (Chamados)
- **Abas de status:**
  - **Abertos:** OS aguardando atendimento, com botão de início rápido.
  - **Em Curso:** OS em andamento pelo técnico, com botão para finalizar e coletar assinatura.
  - **Concluídos:** OS encerradas com visualização de laudo, assinatura, histórico do equipamento e opção de **Reabrir OS** (com estorno opcional das peças utilizadas).
- **Busca rápida e filtro por cidade:** Busca instantânea por nº da OS, cliente, cidade, impressora, nº de série ou descrição do problema, combinada ao filtro de cidades (`CityFilter`).
- **Rascunho automático (`useOsDraft`):** Dados digitados no modal de finalização (laudo, contadores, peças, checklist) são salvos automaticamente para evitar perda se o técnico trocar de app ou a tela bloquear.
- **Encerramento completo (`SignatureModal`):**
  - Laudo técnico e checklist padronizado.
  - Registro de contadores (P&B / Color).
  - Baixa de peças/suprimentos diretamente da **Maleta Técnica**.
  - **Troca de equipamento em campo** integrada à OS (`EquipmentSwapSection`), atualizando contrato, estoque e movimentações.
  - Coleta da **assinatura digital** do cliente em canvas sensível ao toque.
  - Opção de envio imediato do **comprovante via WhatsApp**.

### 4.3 Rota do Dia no Google Maps
- Disponível nas abas **Abertos** e **Em Curso** pelo botão **Rota do dia**.
- Seleciona automaticamente os chamados ativos com endereço válido (priorizando `parceiros_localizacao` e usando `parceiros` como fallback).
- Permite marcar/desmarcar paradas, reordenar a sequência de visitas (subir/descer) e abrir a rota multi-paradas diretamente no **Google Maps** a partir da localização atual do técnico.
- Respeita o limite de paradas por trecho da URL do Google Maps (até 10 pontos por rota: 9 paradas + destino).

### 4.4 Alertas no Dispositivo do Técnico
- Monitora novas OS inseridas em `os_chamados` por canal duplo:
  1. **Supabase Realtime** (`postgres_changes` em `INSERT`).
  2. **Verificação periódica de segurança** a cada 45 segundos + checagem imediata ao retornar para o app (`visibilitychange`).
- Ao detectar um novo chamado elegível:
  - Dispara **notificação nativa do dispositivo** (via Service Worker `registration.showNotification` para compatibilidade com Android PWA, com fallback para `Notification`).
  - Toca **aviso sonoro** gerado localmente via Web Audio API (funciona offline).
  - Aciona **vibração háptica** (`navigator.vibrate`), com padrão reforçado para prioridade Urgente/Alta.
  - Exibe toast in-app, atualiza o badge no ícone de sino no cabeçalho e recarrega a lista de chamados.
- **Painel de controle (ícone de sino no cabeçalho):**
  - Botão **Ativar Notificações no Celular** + orientação automática para iPhone/iPad (instalar na Tela de Início) ou permissão bloqueada.
  - Chaves individuais: ativar/desativar alertas, som, vibração, somente Urgente/Alta e somente cidade filtrada.
  - Histórico dos últimos alertas recebidos na sessão e botão **Testar Alerta Agora**.

### 4.5 Modo Offline Real + Fila de Envio
- **Cache automático (`offlineStore.js`):** Sempre que os dados são carregados online, um snapshot local dos chamados, clientes e métricas é salvo no dispositivo (`raupp_offline_cache_v1`). Se o técnico abrir o app sem internet, os dados mais recentes continuam acessíveis.
- **Fila persistente de ações (`raupp_offline_queue_v1`):**
  - Permite **Iniciar OS** (`start_os`) e **Concluir OS com assinatura, laudo, peças e checklist** (`complete_os`) mesmo offline.
  - Atualiza a tela de forma otimista para o técnico seguir o atendimento sem travar.
- **Sincronização automática e manual:**
  - Ao detectar o retorno da internet (`online`), a fila é enviada automaticamente em ordem cronológica para o Supabase.
  - A barra `OfflineIndicator` e o modal `OfflineQueueModal` mostram o total de pendências, horário do último cache e permitem sincronizar manualmente ou descartar itens com erro.

### 4.6 Maleta Técnica (Estoque Volante)
- Controle individual de peças e suprimentos carregados pelo técnico.
- Agrupamento inteligente por marca e modelo compatível (`supplyOrganizer.js`).
- Alertas visuais de estoque mínimo no badge da barra de navegação.
- Adição manual de itens, baixa automática ao concluir uma OS, consulta de histórico de movimentações e envio de **Solicitação de Reposição** para a matriz (`maleta_solicitacoes_reposicao`).

### 4.7 Remessas / Preparação de Rota
- Criação e acompanhamento de remessas de equipamentos levados em rota para clientes.
- Confirmação de entrega item a item (com vínculo ao cliente/contrato e opção de comprovante WhatsApp) e cancelamento com retorno ao status anterior.
- Destaque automático no card da OS quando o cliente possui remessas ativas.

### 4.8 Clientes e Equipamentos
- Listagem completa de clientes/parceiros filtrável por cidade e busca.
- Visualização de impressoras vinculadas ao cliente, acesso ao **Histórico do Equipamento** (OS anteriores e movimentações), **Vincular Equipamento Disponível** e **Devolver Equipamento ao Estoque**.

### 4.9 Comprovante via WhatsApp
- Monta automaticamente o resumo técnico da OS concluída ou entrega de remessa (`osSummaryBuilder.js`).
- Suporta envio automatizado via **Supabase Edge Function** (quando configurada em `VITE_WHATSAPP_EDGE_FUNCTION`) ou abertura direta via link `wa.me` + cópia da mensagem no `WhatsappReceiptModal`.

---

## 5. Funcionamento do PWA

O aplicativo é configurado via `vite-plugin-pwa` em `vite.config.js`:

- **Manifesto:** Nome `Raupp ERP - App do Técnico` (`Raupp OS`), exibição `standalone` (tela cheia), orientação `portrait`, idioma `pt-BR` e ícones PNG dedicados (`192x192`, `512x512` e `maskable`).
- **Service Worker (`autoUpdate`):**
  - Faz pré-cache de todos os arquivos da aplicação (`js`, `css`, `html`, `ico`, `png`, `svg`, `woff`, `woff2`).
  - Mantém cache `CacheFirst` para Google Fonts e ícones FontAwesome.
  - Atualiza automaticamente (`skipWaiting: true`, `clientsClaim: true`, `cleanupOutdatedCaches: true`) sempre que uma nova versão é publicada.
- **Instalação:**
  - **Android (Chrome/Edge):** Botão **Instalar** no cabeçalho ou menu do navegador → *Instalar aplicativo*.
  - **iOS (Safari):** Botão **Compartilhar → Adicionar à Tela de Início** (necessário também para habilitar notificações no iPhone).

---

## 6. Integração com Banco de Dados (Supabase)

Principais tabelas consumidas pelo aplicativo:

| Tabela | Finalidade |
| --- | --- |
| `profiles` | Dados e perfil (`role`, `nome_completo`, `usuario`) do técnico autenticado |
| `os_chamados` | Ordens de Serviço (abertura, status, laudo, checklist, contadores, assinatura) |
| `parceiros` | Cadastro principal de clientes e endereços |
| `parceiros_localizacao` | Endereços específicos de filiais/unidades dos clientes |
| `equipamentos` | Parque de impressoras (série, status, cliente vinculado, localização) |
| `equipamentos_marcas` / `equipamentos_modelos` | Catálogo de marcas e modelos |
| `equipamentos_movimentacao` | Log de instalações, trocas e devoluções ao estoque |
| `contratos` / `contratos_itens` | Vínculo contratual de equipamentos nos clientes |
| `equipamentos_remessas` / `equipamentos_remessas_itens` | Remessas de equipamentos em rota e confirmação de entrega |
| `produtos` / `produtos_movimentacao` | Estoque volante (maleta técnica) e histórico de movimentações |
| `maleta_solicitacoes_reposicao` | Pedidos de reposição de peças/suprimentos feitos pelo técnico |
| `whatsapp_templates` / `whatsapp_logs` | Modelos e registros de envio de comprovantes via WhatsApp |

---

## 7. Armazenamento Local (`localStorage`)

| Chave | Descrição |
| --- | --- |
| `raupp_theme` | Preferência de tema (`light` ou `dark`) |
| `raupp_offline_cache_v1` | Último snapshot offline de chamados, parceiros e métricas |
| `raupp_offline_queue_v1` | Fila persistente de ações pendentes (`start_os` / `complete_os`) |
| `raupp_alert_prefs_v1` | Preferências de alertas do dispositivo (som, vibração, prioridade, cidade) |
| Rascunhos de OS (`useOsDraft`) | Rascunho temporário dos campos preenchidos durante o encerramento da OS |

---

## 8. Configuração, Execução e Deploy

### 8.1 Variáveis de Ambiente

Crie um arquivo `.env` (ou configure no painel de hospedagem) baseado em `.env.example`:

```env
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_ANON_KEY=sua-chave-anon-publica
# Opcional: nome da Edge Function no Supabase para envio automático de WhatsApp
VITE_WHATSAPP_EDGE_FUNCTION=
```

> **Segurança:** Nunca coloque `service_role` key no frontend. Utilize apenas a `ANON_KEY` protegida por políticas de **Row Level Security (RLS)** no Supabase.

### 8.2 Scripts NPM

```bash
# Instalar dependências
npm install

# Rodar em desenvolvimento (padrão porta 5173 ou variável PORT)
npm run dev

# Validar qualidade e regras de lint (Oxlint)
npm run lint

# Gerar build de produção (pasta dist/ com Service Worker e Manifest)
npm run build

# Visualizar build de produção localmente
npm run preview
```

### 8.3 Hospedagem Recomendada
Por ser uma aplicação **100% estática (SPA + PWA)** que conversa diretamente com o Supabase, pode ser publicada gratuitamente em:
- **Vercel** (recomendado: HTTPS automático, deploy contínuo via GitHub)
- **Netlify** ou **Cloudflare Pages**
- **Render (Static Site)**

Comando de build: `npm run build` · Diretório de publicação: `dist`.

---

## 9. Limitações Conhecidas e Evoluções Futuras

- **Alertas com o app 100% fechado:** Atualmente os alertas funcionam automaticamente enquanto o app estiver aberto ou em segundo plano (e no iPhone após instalado na Tela de Início). Para disparar notificações mesmo com o aplicativo totalmente encerrado no sistema operacional, a evolução recomendada é adicionar **Web Push (VAPID)** com uma **Supabase Edge Function** acionada por trigger na tabela `os_chamados`.
- **Sincronização de troca de equipamento offline:** A fila offline cobre abertura/início e encerramento completo de OS (laudo, checklist, contadores, peças e assinatura); movimentações complexas de troca de equipamento contratual requerem conexão ativa para garantir integridade do parque no Supabase.
