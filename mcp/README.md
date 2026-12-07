# Nyroh MCP (somente leitura)

Servidor MCP que deixa o **Muse** consultar os seus leads do Nyroh CRM: nome, telefone, etapa do pipeline,
ligações, mensagens de WhatsApp, retornos agendados. **Não altera nada** no CRM.

Ferramentas:

| Ferramenta | Para que serve |
|---|---|
| `buscar_leads` | Busca por nome, telefone ou nicho; filtra por etapa, vendedor e estado (`nao_abordado`, `tentado`, `respondeu`) |
| `ver_lead` | Ficha completa de um lead, com histórico de ligações e mensagens |
| `resumo_pipeline` | Contagem por etapa e por estado de contato |
| `follow_ups_pendentes` | Retornos agendados até uma data (padrão: agora) |

## Como funciona

- Entra no Nyroh com `NYROH_EMAIL` e `NYROH_PASSWORD` (a mesma conta que você usa) e reaproveita a sessão.
- Só o endpoint `POST /mcp` aceita chamadas, e exige o cabeçalho `Authorization: Bearer <MCP_TOKEN>`.
- Sem `MCP_TOKEN` com pelo menos 32 caracteres, o servidor nem sobe.

## Rodar local (teste)

```powershell
cd mcp
copy .env.example .env      # e preencha os valores
npm install
npm run dev
```

Verificar: `http://localhost:3000/health` deve responder `{"ok":true,...}`.

## Subir no Railway (como um serviço novo no mesmo projeto)

1. No projeto Railway do Nyroh, clique em **+ New → GitHub Repo** e escolha o **mesmo repositório** do CRM.
2. Abra o serviço criado e, em **Settings**:
   - **Root Directory:** `mcp`
   - **Start Command:** `npm start` (já é o padrão do `package.json`)
3. Em **Variables**, adicione `NYROH_URL`, `NYROH_EMAIL`, `NYROH_PASSWORD` e `MCP_TOKEN`
   (os mesmos do `.env.example`). Não precisa colocar `PORT`.
4. Em **Settings → Networking**, gere um domínio público. A URL do MCP fica assim:
   `https://SEU-MCP.up.railway.app/mcp`
5. Teste: `https://SEU-MCP.up.railway.app/health`.

Quando você der `git push`, o Railway faz o deploy deste serviço sozinho (e, se os PR environments
estiverem ativos no projeto, cria a versão de preview também).

## Conectar no Muse

Em Configurações do Muse, procure a área de **conectores** e adicione um servidor MCP remoto:

- **URL:** `https://SEU-MCP.up.railway.app/mcp`
- **Autenticação:** cabeçalho `Authorization: Bearer <MCP_TOKEN>` (ou o campo de token, se o Muse pedir)

Se o Muse só aceitar OAuth ou não aceitar MCP remoto, a conexão não vai funcionar por aí.
Isso só dá para confirmar na tela dele.

## Segurança

- Tudo passa por HTTPS no Railway. Não exponha o `MCP_TOKEN` em lugar nenhum; se vazar, gere outro e atualize as variáveis.
- Para revogar o acesso do Muse de uma vez, troque o `MCP_TOKEN` ou a senha do Nyroh.
- Os dados dos leads são pessoais de terceiros. O que o Muse lê passa pelos servidores da Meta.
