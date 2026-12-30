# Especificação Técnica Completa para Porting Nativo — Android Studio (Kotlin + Jetpack Compose)

**Projeto:** Raupp ERP — App do Técnico (`raupp-tecnico-app`)  
**Empresa:** Raupp Soluções em Impressão  
**Objetivo:** Documento de referência integral para reconstruir o aplicativo em **Android Nativo (Android Studio / Kotlin / Jetpack Compose / Material 3)** mantendo **100% de compatibilidade** com o banco de dados **Supabase (PostgreSQL + Auth + Realtime)** e com o **ERP Web** já em produção.

---

## 1. Visão Geral & Arquitetura Recomendada no Android Studio

O aplicativo é a ferramenta de campo dos técnicos de manutenção de impressoras da Raupp. Ele consome diretamente o projeto **Supabase** existente (sem backend intermediário), respeitando as políticas de **Row Level Security (RLS)**.

### 1.1 Stack Android Recomendado
| Camada | Biblioteca / Tecnologia Recomendada | Equivalente no Web/PWA Atual |
| --- | --- | --- |
| Linguagem & UI | Kotlin + Jetpack Compose + Material 3 | React 19 + CSS Vanilla (`index.css`) |
| Arquitetura | Clean Architecture + MVVM (`ViewModel` + `StateFlow`) | Hooks (`useChamados`, `useOsAlerts`, `useRemessas`) |
| Injeção de Dependência | Hilt (`dagger-hilt`) | Context API (`AuthContext`, `ToastContext`) |
| Backend / Auth / Realtime | `io.github.jan-tennert.supabase` (`postgrest-kt`, `gotrue-kt`, `realtime-kt`, `functions-kt`) + Ktor | `@supabase/supabase-js` |
| Cache Offline & Fila | **Room Database** + **WorkManager** (`NetworkType.CONNECTED`) | `localStorage` (`offlineStore.js`) |
| Preferências & Rascunhos | **Jetpack DataStore** (Preferences) | `localStorage` (`useTheme`, `useOsDraft`, `deviceAlertService`) |
| Assinatura Digital | `Canvas` Compose (`PointerInput` / `Path`) exportando PNG Base64 | HTML5 `<canvas>` (`SignatureModal.jsx`) |
| Notificações & Alertas | `NotificationManagerCompat` + `NotificationChannel` + `VibratorManager` + `RingtoneManager` (+ opcional **FCM** p/ app fechado) | Service Worker Notification + Web Audio + `navigator.vibrate` |
| Navegação GPS & WhatsApp | `Intent(Intent.ACTION_VIEW, Uri.parse(...))` (Google Maps & `wa.me`) | `routeBuilder.js` + `osSummaryBuilder.js` |

### 1.2 Configuração de Segredos (`local.properties` → `BuildConfig`)
Nunca versionar chaves no Git. Carregue no `build.gradle.kts` via `local.properties`:
```properties
SUPABASE_URL=https://seu-projeto.supabase.co
SUPABASE_ANON_KEY=sua-chave-anon-publica
WHATSAPP_EDGE_FUNCTION=
```
> Utilize **exclusivamente** a `ANON_KEY` (nunca `service_role`). Todas as operações exigem sessão autenticada (`GoTrue` JWT).

---

## 2. Autenticação e Regras de Login

Implementar em `AuthRepository` espelhando exatamente `src/services/supabase/authService.js`:

1. **Formatação Inteligente de Usuário/E-mail (`formatEmail`):**
   - Se o texto digitado contiver `@`: remover espaços e converter para minúsculas.
   - Se **não** contiver `@` (login por nome de usuário): remover acentos (normalização NFD), converter para minúsculas, trocar espaços por `.`, remover caracteres fora de `[a-z0-9._-]` e concatenar `@raupp.com.br`.
   - Exemplo: `"João Silva"` → `"joao.silva@raupp.com.br"`.
2. **Login:** `supabase.auth.signInWith(Email) { email = loginEmail; password = cleanPassword }`.
3. **Cadastro (SignUp):** Senha mínima de 6 caracteres. Passar `data = { nome: cleanUsuario }` nos metadados. Após sessão ativa, fazer `upsert` na tabela `profiles`:
   ```json
   {
     "id_profiles": "<user.id>",
     "nome_completo": "<cleanUsuario>",
     "usuario": "<cleanUsuario>",
     "email_recuperacao": "<loginEmail>",
     "updated_at": "<ISO-8601>"
   }
   ```
4. **Sessão Persistente:** Observar mudanças de sessão (`sessionStatus` no `supabase-kt`). No `logout`, limpar cache local e estado de tela, mantendo ou avisando caso existam pendências offline na fila.

---

## 3. Banco de Dados Supabase — Esquema Exato (14 Tabelas)

> **Regra Crítica de Paginação:** O PostgREST limita consultas a **1.000 linhas por requisição**. Implemente um helper `fetchAllPages(pageSize = 1000, maxPages = 15)` usando `.range(from, to)` até receber um bloco menor que `pageSize`, exatamente como em `src/services/supabase/shared.js`.

> **Regra Crítica de CHECK Constraints (`runWithStatusFallback`):** Algumas tabelas possuem constraints PostgreSQL (`código 23514`) que variam entre ambientes. Para status de `contratos_itens`, `equipamentos`, `equipamentos_remessas` e `equipamentos_remessas_itens`, implemente retry ordenado de candidatos quando o erro for `23514` ou contiver `"check constraint"`.

### 3.1 `profiles`
- **Colunas:** `id_profiles` (PK, UUID do Auth), `nome_completo`, `usuario`, `role`, `email_recuperacao`, `updated_at`.
- **Uso:** Resolver nome do técnico designado/responsável nas OS (`tecnico_designado_id` → `profiles.id_profiles`). Fallback: `os.checklist_atendimento.tecnico_finalizacao_nome`.

### 3.2 `os_chamados` (Tabela Central)
**Colunas válidas aceitas em `UPDATE` (`VALID_OS_COLUMNS`):**
`id_os_chamados` (PK), `numero_os`, `origem`, `parceiros_id`, `parceiros_localizacao_id`, `equipamentos_id`, `tipo_chamado`, `status_chamado`, `medidor_atendimento`, `os_equipamento_descricao`, `os_equipamento_serie`, `os_equipamento_acessorios`, `tipo_os`, `status_os`, `prioridade`, `solicitante_nome`, `solicitante_telefone`, `data_agendamento`, `descricao_problema`, `laudo_tecnico`, `tecnico_designado_id`, `valor_servico`, `valor_pecas`, `data_abertura`, `data_fechamento`, `updated_at`, `contratos_id`, `checklist_atendimento` (JSONB).

**Regras automáticas no `UPDATE` de `os_chamados`:**
- Sempre atualizar `updated_at = nowIso()`.
- Quando `status_chamado` for `'em_atendimento'` ou `'concluido'` e `tecnico_designado_id` estiver vazio, preencher automaticamente com `session.user.id`.
- Quando `status_chamado == 'concluido'` e `data_fechamento` estiver vazio, preencher com `nowIso()`.
- Se `contador_pb_atendimento` ou `contador_cor_atendimento` forem informados na UI, mapear para `medidor_atendimento = pb ?? cor`.
- **Fallback de coluna `checklist_atendimento`:** Se o PostgREST retornar erro `42703`, `PGRST204` ou mensagem contendo `checklist_atendimento`, remover `checklist_atendimento` do payload e reenviar o `UPDATE` (o resumo já vai serializado dentro de `laudo_tecnico`).

### 3.3 `parceiros` & `parceiros_localizacao`
- **`parceiros`:** `id_parceiros` (PK), `nome_principal`, `end_logradouro`, `end_numero`, `end_complemento`, `end_bairro`, `end_cidade`, `end_uf`, `end_cep`, `contato1_nome`, `contato1_fone`, `contato2_fone`, demais campos cadastrais.
- **`parceiros_localizacao`:** `id_parceiros_localizacao` (PK), `parceiros_id` (FK), `nome_site`, `end_logradouro`, `end_numero`, `end_complemento`, `end_bairro`, `end_cidade`, `end_uf`, `end_cep`, `contato1_nome`, `contato1_fone`, `contato2_fone`.
- **Prioridade de endereço/telefone:** Sempre priorizar `parceiros_localizacao` (unidade/filial) com fallback para `parceiros` (matriz).

### 3.4 `equipamentos`, `equipamentos_marcas`, `equipamentos_modelos`
- **`equipamentos`:** `id_equipamentos` (PK), `patrimonio`, `numero_serie`, `status` (`'Disponível'`, `'Locado'`, `'Em Manutenção'`, `'Reservado'`, `'Em Trânsito'`), `localizacao_id` (FK → `parceiros_localizacao`), `marca_id`, `modelo_id`, `contador_inicial`, `detalhes_equipamento`, `deleted_at` (filtrar sempre `.is("deleted_at", null)`), `updated_at`.
- **`equipamentos_marcas`:** `id_marca`, `nome_marca`.
- **`equipamentos_modelos`:** `id_modelo`, `nome_modelo`.
- **Match de equipamento na OS:** Primeiro por `os.equipamentos_id == eq.id_equipamentos`; fallback por `os.os_equipamento_serie.trim().uppercase() == eq.numero_serie.trim().uppercase()`.

### 3.5 `equipamentos_movimentacao`
- **Colunas:** `equipamento_id`, `localizacao_origem_id`, `localizacao_destino_id`, `ordem_servico_id`, `tipo_movimentacao` (`'Instalação'`, `'Retirada'`, `'Envio para Manutenção'`, `'Retorno de Manutenção'`), `contador_leitura` (int >= 0), `endereco_ip`, `descricao_motivo`, `usuario_id`, `data_movimentacao` (ISO-8601).

### 3.6 `contratos` & `contratos_itens`
- **`contratos`:** `id_contratos` (PK), `numero_contrato`, `parceiros_id`, `status`, `created_at`.
- **`contratos_itens`:** `id_contratos_itens` (PK), `contratos_id`, `equipamentos_id`, `parceiros_localizacao_id`, `status`, `departamento`, `endereco_ip`, `data_instalacao` (`YYYY-MM-DD`), `data_retirada` (`YYYY-MM-DD` ou `null`), `created_at`, `updated_at`, além de colunas comerciais/financeiras (franquias, valores) que **devem ser preservadas/clonadas** nas trocas!
- **Item ativo (`isActiveContractItem`):** `data_retirada == null` E `status.lowercase()` NÃO está em `["retirado", "inativo", "cancelado", "substituido", "substituído", "encerrado"]`.
- **Encerramento de item (`closeContractItemRow`):** Tentar `status` com fallback `["Substituído", "Retirado", "Inativo"]` + `data_retirada = todayDate` (`YYYY-MM-DD`).

### 3.7 `equipamentos_remessas` & `equipamentos_remessas_itens`
- **`equipamentos_remessas`:** `id_remessa` (PK), `codigo` (`REM-YYYYMMDD-XXX`), `status`, `parceiro_id`, `localizacao_id`, `contrato_id`, `data_envio` (`YYYY-MM-DD`), `observacoes`, `created_at`, `updated_at`.
- **`equipamentos_remessas_itens`:** `id_remessa_item` (PK), `remessa_id`, `equipamento_novo_id`, `equipamento_antigo_id`, `destino_antigo` (`'Em Manutenção'` | `'Disponível'`), `parceiros_localizacao_id`, `contrato_item_id`, `status`, `endereco_ip`, `contador_inicial_novo`, `contador_final_antigo`, `data_retirada`, `observacoes`, `created_at`, `updated_at`.
- **Candidatos de status com fallback (CHECK `23514`):**
  - Criar remessa: `["Reservada", "Em Trânsito", "Aberta", "Pendente", "Enviada", "pendente", "aberta"]`
  - Criar item: `["Reservado", "Pendente", "Em Trânsito", "Aguardando", "pendente", "reservado"]`
  - Reservar equipamento: `["Reservado", "Em Trânsito"]`
  - Concluir item: `["Concluído", "Instalado", "Efetivado", "Entregue", "concluido"]`
  - Concluir remessa: `["Concluída", "Concluído", "Finalizada", "Entregue", "Efetivada", "concluida"]`
  - Cancelar remessa: `["Cancelada", "Cancelado", "cancelada"]` / item: `["Cancelado", "Cancelada", "cancelado"]`

### 3.8 `produtos`, `produtos_movimentacao` & `maleta_solicitacoes_reposicao`
- **`produtos`:** `id_produtos` (PK), `codigo_sku`, `nome_produto`, `categoria` (padrão `'Peças'`), `marca_modelo_compativel` (padrão `'Multimarca'`), `qtd_estoque`, `qtd_estoque_minimo` (padrão `1`), `unidade_medida` (padrão `'UN'`/`'unid'`), `preco_custo_efetivo`, `preco_custo`, `preco_venda`, `status` (`'Ativo'`), `updated_at`.
- **`produtos_movimentacao` (Kardex):** `id_movimentacao` (PK), `produto_id`, `tipo_movimentacao`, `quantidade` (int >= 1), `valor_unitario`, `observacao`, `os_chamado_id`, `created_at`.
  - **Tipos exatos gravados:** `'Entrada (Inicial)'`, `'Ajuste de Inventário (-)'`, `'Devolução ao Estoque (+)'`, `'Saída OS Técnico'`, `'Estorno Reabertura OS (+)'`.
- **`maleta_solicitacoes_reposicao`:** `id` (PK), `tecnico_id`, `produto_id`, `peca_nome`, `qtd_solicitada`, `observacao`, `status` (`'pendente'`), `created_at`. (Tratar graciosamente tabela inexistente códigos `42P01` / `PGRST205`).

### 3.9 `whatsapp_templates` & `whatsapp_logs`
- **`whatsapp_templates`:** `id`, `codigo` (buscar `'os_status'` com `ativo = true`), `nome`, `conteudo`, `ativo`.
- **`whatsapp_logs`:** `id`, `chamado_id`, `parceiro_id`, `telefone`, `tipo_evento` (`'os_status'` ou `'remessa_entrega'`), `mensagem`, `status` (`'enviado'`), `erro_detalhe`, `external_id` (`'app_tecnico_wa'` ou `'app_tecnico_remessa_wa'` ou ID da Edge Function), `usuario_id`.

---

## 4. Regras de Negócio Exatas (Paridade 100% com o ERP)

### 4.1 Normalização de Status
- **OS (`status_chamado`):**
  - `aberto`: `aberto`, `abertos`, `novo`, `pendente`
  - `em_atendimento`: `em_atendimento`, `em_curso`, `em curso`, `em atendimento`
  - `concluido`: `concluido`, `concluído`, `fechado`, `finalizado`
- **Remessas (`normalizeRemessaStatusGroup`):** normalizar sem acentos + minúsculas:
  - Contém `cancel`, `estorn` ou `recus` → `'cancelada'`
  - Contém `conclu`, `finaliz`, `entreg`, `efetiv`, `instalad` ou `fechad` → `'concluida'`
  - Demais casos → `'ativa'`

### 4.2 Detecção de Marca, Modelo e Série (`brandDetector.js`)
- **Ordem de busca do número de série:** `os.os_equipamento_serie`, `os.numero_serie`, `os.num_serie`, `os.serial`, `eq.numero_serie`, `eq.num_serie`, `eq.serial`, `eq.serial_number`, `eq.nr_serie`, `eq.n_serie`, `eq.equipamento_serie` (ignorar vazios, `'N/A'`, `'null'`; retornar em MAIÚSCULAS).
- **Marcas reconhecidas por substring:** `Brother`, `HP` (`hp`/`hewlett`), `Samsung`, `Lexmark`, `Kyocera`, `Ricoh`, `Canon`, `Epson`, `Xerox`, `Pantum`, `Konica Minolta` (`konica`/`minolta`/`bizhub`), `OKI` (`okidata`/`oki`).

### 4.3 Checklist Técnico Obrigatório (7 Categorias / 20 Itens)
Status permitidos por item: `'pendente'`, `'ok'`, `'atencao'`, `'na'`. **Nenhum item pode ficar `'pendente'` ao encerrar a OS.**

1. **1. Qualidade:** `Qualidade de digitalização` · `Qualidade de cópia`
2. **2. Componentes:** `Toner` · `Cilindro` · `Fusor`
3. **3. Consumíveis:** `Rolete de retardo da bandeja` · `Rolete de tração do ADF` · `Separador de papel do ADF` · `Separador de papel da bandeja`
4. **4. Limpeza:** `Limpeza geral do equipamento`
5. **5. Software de monitoramento:** `Equipamento adicionado ao software` · `Localização atualizada (quando houver troca)` · `Padrão de nomenclatura respeitado`
6. **6. Orientações ao cliente:** `Posicionamento correto do papel` · `Orientação sobre umidade do papel` · `Ajuste do guia de papel da bandeja` · `Limite de papel e manuseio da bandeja` · `Utilização das bandejas conforme gramatura`
7. **7. Identificação:** `Patrimônio verificado` · `Tag de chamado verificada`

**Estrutura JSON salva em `os_chamados.checklist_atendimento`:**
```json
{
  "checklist": [
    { "categoria": "1. Qualidade", "itens": [{ "descricao": "Qualidade de digitalização", "status": "ok" }] }
  ],
  "observacoes": "Texto opcional",
  "tecnico_finalizacao_nome": "Nome do Técnico",
  "troca_equipamento": {
    "equipamento_novo_id": 123,
    "equipamento_novo_nome": "Brother DCP-L5652DN (Pat. 101 · Série XYZ)",
    "destino_antigo": "Em Manutenção",
    "tipo_troca": "definitiva",
    "contador_retirada": 45200,
    "contador_instalacao": 1200,
    "endereco_ip": "192.168.1.50",
    "setor": "Financeiro",
    "remessa_codigo": "REM-20261230-421"
  }
}
```

### 4.4 Formato Exato de Serialização e Parse do `laudo_tecnico`
Para que o ERP Web e o App Android leiam exatamente os mesmos laudos e assinaturas, preserve **verbatim** os delimitadores abaixo:

```text
<Laudo principal sanitizado>
--- TROCA DE EQUIPAMENTO ---
Tipo: Definitiva | Provisória (Backup)
Retirado: <Impressora Antiga> (Série <SERIE>) -> <Em Manutenção|Disponível> (Cont.: <N>)
Instalado: <Impressora Nova> (Cont. inicial: <N>)
Remessa: <REM-...>
Setor: <Setor>
IP: <IP>
--- PEÇAS UTILIZADAS (ESTOQUE VOLANTE) ---
- <qtd>x <nome> [<codigo>]
--- CONTADORES ---
P&B: <pb> | Color: <cor>
--- CHECKLIST TÉCNICO ---
1. Qualidade:
  [OK] Qualidade de digitalização
...
Observações do Checklist: <obs>
---ASSINATURA---
data:image/png;base64,<BASE64_PNG_DA_ASSINATURA>
```
- **Sanitização antes de concatenar:** Substituir ocorrências literais de `---ASSINATURA---`, `[Assinatura Digital]:` e cabeçalhos `--- ... ---` digitados pelo técnico no texto livre.
- **Leitura na tela de OS Concluídas (`parseClosedOsLaudo`):** Separar a assinatura por `---ASSINATURA---` (ou legado `[Assinatura Digital]:`), validar `data:image/(png|jpeg|jpg|webp);base64,...` ou `https://`, e dividir as seções pelo regex `/---\s*(TROCA DE EQUIPAMENTO|PEÇAS UTILIZADAS(?:\s*\([^)]*\))?|CONTADORES|CHECKLIST TÉCNICO)\s*---/g`.

### 4.5 Pipeline de Encerramento de OS (`executeCompleteOsServer`)
Executar **estritamente nesta ordem** para garantir integridade:
1. **Validações locais:** checklist 100% preenchido (0 pendentes), laudo não vazio, assinatura desenhada, contadores >= 0, telefone WhatsApp >= 8 dígitos (se envio marcado), equipamento substituto selecionado (se troca marcada).
2. **Etapa 1 — Atualizar `os_chamados`:** `status_chamado = 'concluido'`, `laudo_tecnico`, `checklist_atendimento`, `medidor_atendimento`, `tecnico_designado_id`, `data_fechamento`.
3. **Etapa 2 — Baixa de peças (`darBaixaPecasOS`):** Para cada peça aplicada, decrementar `produtos.qtd_estoque` (mínimo 0) e inserir movimentação `'Saída OS Técnico'` em `produtos_movimentacao` vinculando `os_chamado_id`.
4. **Etapa 3 — Troca de equipamento (se habilitada):**
   - Máquina antiga → `equipamentos.status = destinoAntigo` (`'Em Manutenção'` ou `'Disponível'`), `localizacao_id = null`, inserir `equipamentos_movimentacao` (`'Envio para Manutenção'` ou `'Retirada'`).
   - Máquina nova → `equipamentos.status = 'Locado'`, `localizacao_id = localizacaoClienteId`, inserir `equipamentos_movimentacao` (`'Instalação'`).
   - Contrato (`contratos_itens`): clonar todos os campos comerciais da linha ativa anterior para a nova máquina (com `data_instalacao = hoje`, `data_retirada = null`) e só depois encerrar a linha anterior (`closeContractItemRow`). Fallback: atualizar `equipamentos_id` in-place se houver trigger/unique.
   - Se a máquina nova veio de uma remessa ativa do cliente, concluir o item em `equipamentos_remessas_itens` e, se não houver mais itens ativos, concluir `equipamentos_remessas`.
5. **Etapa 4 — WhatsApp (se habilitado):** Carregar template `os_status` (ou usar `DEFAULT_OS_STATUS_TEMPLATE`), renderizar placeholders (`{{numero_os}}`, `{{contato_prefixo}}`, `{{cliente}}`, `{{status}}`, `{{equipamento}}`, `{{detalhes_extras}}`), tentar Edge Function se configurada, gravar `whatsapp_logs` e abrir `https://wa.me/55<digitos>?text=<urlEncoded>` via `Intent.ACTION_VIEW`.

### 4.6 Reabertura de OS Concluída (`reopenOs`)
1. Atualizar `os_chamados`: `status_chamado` para `'em_atendimento'` (ou `'aberto'`), `data_fechamento = null`. Se houver motivo, anexar em `descricao_problema`: `"\n[Reaberta em dd/MM/yyyy HH:mm por <tecnico>]: <motivo>"`.
2. Se `estornarPecas == true`: consultar `produtos_movimentacao` com `os_chamado_id == osId`, calcular **saldo líquido** (somar saídas, subtrair estornos anteriores para impedir estorno duplicado), somar de volta em `produtos.qtd_estoque` e gravar Kardex `'Estorno Reabertura OS (+)'`.

### 4.7 Rota do Dia no Google Maps (`routeBuilder.js`)
- Considera OS das abas `Abertos` e `Em Curso` (respeitando filtro de cidade).
- Extrai endereço limpo para geocodificação: `"[logradouro, numero], [bairro], [cidade - UF], [cep]"` (sem colchetes de nome da unidade nem complemento de sala).
- **Ordenação inicial automática:** `Em Curso` primeiro → Prioridade (`urgente=0`, `alta=1`, `normal=2`, `baixa=3`) → Cidade (A-Z) → Cliente (A-Z).
- Permite marcar/desmarcar e reordenar paradas (máximo **10 paradas** por URL do Google Maps: 9 `waypoints` separados por `|` + 1 `destination`).
- **URL gerada:**
  - Com localização atual: `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=<ultima>&waypoints=<parada1|parada2|...>`
  - No Android: disparar `Intent(Intent.ACTION_VIEW, Uri.parse(url))` preferindo `setPackage("com.google.android.apps.maps")` com fallback para o navegador.

---

## 5. Modo Offline Real + Fila de Sincronização (Room + WorkManager)

Substitua o `localStorage` do PWA por **Room Database** + **WorkManager** mantendo a mesma semântica de `src/services/offline/offlineStore.js`:

1. **Snapshot Local (Room Tables):**
   - Persistir última carga de `os_chamados`, `parceiros`, `parceiros_localizacao`, `equipamentos` e `lastCacheSavedAt`.
   - Ao abrir sem rede ou receber erro de conectividade, hidratar a UI com o snapshot + aplicar otimisticamente a fila pendente (`_pendingSync = true`).
2. **Fila Persistente (`offline_action_queue`):**
   - Ações suportadas: `start_os` e `complete_os` (armazenando `osId`, `payloadJson`, `pecasJson`, `osMetaJson`, `whatsappOptionsJson`, `trocaOptionsJson`, `createdAt`, `lastError`).
   - **Regra de deduplicação:**
     - `start_os`: ignorar se já existe `start_os` ou `complete_os` na fila para o mesmo `osId`.
     - `complete_os`: remover qualquer pendência anterior do mesmo `osId` e inserir a nova conclusão no final da fila.
3. **Worker de Sincronização (`OfflineSyncWorker`):**
   - Agendar via `WorkManager` com `Constraints(requiredNetworkType = NetworkType.CONNECTED)` + gatilho imediato no `ConnectivityManager.NetworkCallback` e botão manual no modal **Fila Offline**.
   - Processar itens em ordem FIFO: em erro de rede, interromper o loop e reagendar; em erro de regra de negócio, registrar `lastError` na ação para o técnico revisar ou descartar no modal.

---

## 6. Alertas no Dispositivo do Técnico (Realtime + Background Android)

### 6.1 Regras de Detecção e Filtros (`useOsAlerts.js`)
- **Semear IDs conhecidos:** Na primeira carga de `os_chamados`, salvar todos os `id_os_chamados` em um `Set` para nunca disparar alerta de OS antigas.
- **Canal Duplo (App Aberto / Foreground):**
  1. `supabase.realtime` inscrito em `postgres_changes` (`INSERT` em `public.os_chamados`).
  2. Polling leve a cada **45 segundos** (`SELECT` das últimas 25 OS ordenadas por `id_os_chamados DESC`) + checagem imediata no `Lifecycle.Event.ON_RESUME`.
- **Filtros configuráveis (persistir em DataStore):**
  - `enabled` (bool, padrão `true`)
  - `sound` (bool, padrão `true`)
  - `vibrate` (bool, padrão `true`)
  - `onlyHighPriority` (bool, padrão `false` — aceita apenas `urgente` ou `alta`)
  - `onlySelectedCity` (bool, padrão `false` — compara cidade normalizada sem acentos)
- Apenas OS com status equivalente a `aberto` disparam alerta.

### 6.2 Notificação Nativa Android (Diferencial Nativo!)
- Criar dois `NotificationChannel` (Android 8+):
  - `raupp_os_normal` (`IMPORTANCE_HIGH`, som padrão, vibração `[0, 180, 90, 180]`)
  - `raupp_os_urgente` (`IMPORTANCE_HIGH`, som de alarme/destaque, vibração `[0, 260, 100, 260, 100, 320]`)
- Solicitar permissão `Manifest.permission.POST_NOTIFICATIONS` no Android 13+ (API 33) pelo botão **Ativar Notificações no Celular** no modal de alertas.
- **Vantagem do Android Nativo (App 100% Fechado):** Para receber alertas mesmo com o app totalmente fechado, configure **Firebase Cloud Messaging (FCM)** salvando o `fcm_token` do técnico em uma tabela `tecnico_dispositivos` no Supabase e disparando via **Database Webhook → Supabase Edge Function → FCM HTTP v1** sempre que houver `INSERT` em `os_chamados`.

---

## 7. Mapa de Telas, Navegação e Modais (Jetpack Compose)

### 7.1 Estrutura Principal
- **Tela `LoginScreen`:** Logo Raupp, toggle de tema no topo, campos Usuário/E-mail e Senha, alternância Login / Criar Conta.
- **Shell Autenticado (`Scaffold`):**
  - **TopAppBar (`Header`):** Logo + nome do técnico; ícones de **Sino de Alertas** (com badge vermelho de não lidos), **Tema Claro/Escuro**, **Atualizar**, **Sair**.
  - **BottomNavigationBar (`TabNav`):** 4 destinos principais:
    1. `Chamados` (com sub-abas segmentadas no topo: **Abertos**, **Em Curso**, **Concluídos** + contadores)
    2. `Clientes` (com contador)
    3. `Remessas` (com badge de remessas ativas)
    4. `Maleta` (com badge de total / alerta de estoque mínimo)
  - **Barra de Filtros (exceto na Maleta):** `CityFilter` (chips horizontais com contagem por cidade).
  - **Barra de Ferramentas OS (Abertos e Em Curso):** Campo de busca rápida + botão **Rota do dia** (com pill de contagem).
  - **Banner Persistente (`OfflineIndicator`):** Aparece quando offline ou quando há itens na fila de envio (abre `OfflineQueueSheet` / botão Sincronizar Agora).

### 7.2 Lista Completa de Modais / Bottom Sheets (13)
1. **`SignatureModal` (Bottom Sheet de Encerramento):** Checklist expansível por categoria com atalho "Marcar categoria OK", laudo técnico, contadores P&B/Color, seletor de peças da Maleta, `EquipmentSwapSection` (com sugestão automática de itens de remessas reservadas do cliente), toggle + prévia do WhatsApp, Canvas de assinatura touch.
2. **`DayRouteModal`:** Lista de paradas com checkbox, badges de prioridade/status, botões ↑/↓ para reordenar, toggle "Partir da minha localização atual" e botão "Abrir Rota no Google Maps".
3. **`AlertSettingsModal`:** Status da permissão do aparelho, botão ativar notificações, 5 switches de preferência, histórico dos últimos 20 alertas da sessão e botão **Testar Alerta Agora**.
4. **`OfflineQueueModal`:** Status de conexão, timestamp do último cache, lista de pendências com botão Sincronizar Agora e Descartar item.
5. **`WhatsappReceiptModal`:** Prévia da mensagem gerada, botões **Abrir no WhatsApp** (`wa.me`) e **Copiar Mensagem**.
6. **`EquipmentHistoryModal`:** Últimas 10 OS do equipamento (com técnico, data, problema, laudo parseado e contadores).
7. **`ReopenOsModal`:** Escolha do status destino (`Em Curso` ou `Abertos`), campo motivo obrigatório/opcional, consulta automática de peças baixadas (`getPecasBaixadasNaOS`) e checkbox "Estornar peças ao estoque".
8. **`ReturnEquipmentModal`:** Busca de equipamentos fora de estoque (`neq('status', 'Disponível')`) e confirmação de devolução ao estoque (`Disponível`) + encerramento de contrato.
9. **`AssignEquipmentModal`:** Vinculação/instalação ou retorno de manutenção de equipamento (`Disponível` ou `Em Manutenção`) a um cliente, com filial, contrato, setor, IP e contador inicial.
10. **`AddPecaModal` (Maleta):** Cadastro de nova peça/suprimento em `produtos` com entrada inicial no Kardex.
11. **`MaletaHistoryModal` (Maleta):** Últimas 50 movimentações de `produtos_movimentacao`.
12. **`SolicitarReposicaoModal` (Maleta):** Envio e listagem de pedidos em `maleta_solicitacoes_reposicao`.
13. **Modais de Remessas:** `NovaRemessaModal`, `ConfirmarEntregaModal` (com comprovante WhatsApp opcional) e `CancelarRemessaModal`.

---

## 8. Design System — Tokens de Cores Oficiais (`Color.kt` / Material 3)

Extraído diretamente de `src/index.css` para manter identidade visual idêntica entre Web PWA e Android Nativo:

| Token Semântico | Dark Field (`dark`) | High-Contrast Light (`light`) | Uso na UI |
| --- | --- | --- | --- |
| `BgCanvas` | `#070B14` | `#F1F5F9` | Fundo geral das telas |
| `BgCardSolid` | `#0F172A` | `#FFFFFF` | Cards de OS, Clientes e Modais |
| `BgSurfaceSub` | `#0B1120` | `#F1F5F9` | Caixas internas, blocos de resumo |
| `BgInput` | `#0A101E` | `#FFFFFF` | Campos de texto e busca |
| `RauppBluePrimary` | `#00A2E8` | `#0284C7` | Cor primária da marca / CTA |
| `RauppBlueDark` | `#0284C7` | `#0369A1` | Hover / estado pressionado |
| `RauppOrange` | `#F97316` | `#EA580C` | Destaques secundários / alertas |
| `TextPrimary` | `#F8FAFC` | `#0F172A` | Títulos e números de OS |
| `TextBody` | `#DDE5F0` | `#1E293B` | Corpo de texto e laudos |
| `TextSecondary` | `#A3B3C9` | `#475569` | Subtítulos, endereços, metadados |
| `OkText` | `#34D399` | `#047857` | Sucesso / Concluído / OK |
| `WarnText` | `#FBBF24` | `#B45309` | Avisos / Fila offline / Atenção |
| `DangerText` | `#F87171` | `#B91C1C` | Erros / Estoque crítico / Cancelar |
| `PrioUrgente` | `#EF4444` | `#DC2626` | Badge prioridade Urgente |
| `PrioAlta` | `#F59E0B` | `#D97706` | Badge prioridade Alta |
| `PrioNormal` | `#38BDF8` | `#0284C7` | Badge prioridade Normal |
| `PrioBaixa` | `#10B981` | `#059669` | Badge prioridade Baixa |

- **Tipografia:** Fonte `Inter` (Regular 400, Medium 500, SemiBold 600, Bold 700).
- **Alvos de toque:** Mínimo `44.dp` × `44.dp` (padrão Material `48.dp`) para uso confortável em campo com uma mão.
- **Logotipo:** Utilizar `public/assets/logo.png` sempre sobre container escuro (`#0F172A`) devido às letras brancas do logo oficial.

---

## 9. `AndroidManifest.xml` — Permissões & Queries Necessárias

```xml
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
<uses-permission android:name="android.permission.VIBRATE" />

<!-- Necessário no Android 11+ (API 30+) para detectar Google Maps e WhatsApp -->
<queries>
    <package android:name="com.google.android.apps.maps" />
    <package android:name="com.whatsapp" />
    <package android:name="com.whatsapp.w4b" />
</queries>
```

---

## 10. Checklist de Paridade para Validação Final no Android Studio

- [ ] Login funciona tanto com e-mail completo quanto apenas com `usuario` (auto-completando `@raupp.com.br`).
- [ ] Paginação carrega mais de 1.000 registros em `os_chamados`, `parceiros`, `equipamentos` e `produtos`.
- [ ] Encerramento de OS gera `laudo_tecnico` com os delimitadores exatos e assinatura `data:image/png;base64,...` visível no ERP Web.
- [ ] Baixa de peças grava Kardex `'Saída OS Técnico'` e reabertura com estorno impede estorno duplicado.
- [ ] Troca de equipamento preserva valores/franquias ao clonar `contratos_itens` e encerra a remessa vinculada.
- [ ] Iniciar e concluir OS em Modo Avião persiste no Room e sincroniza automaticamente ao religar internet.
- [ ] Botão **Rota do dia** abre o Google Maps nativo com até 10 paradas na ordem escolhida pelo técnico.
- [ ] Novo `INSERT` em `os_chamados` dispara notificação nativa no Android com som/vibração respeitando filtros de prioridade e cidade.
- [ ] Comprovante de OS e de Remessa abre no WhatsApp com texto formatado e grava registro em `whatsapp_logs`.
