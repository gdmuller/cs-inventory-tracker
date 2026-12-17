# CS Inventory Tracker

Versão em React 19 e TypeScript, com Vite, Tailwind CSS 4 e componentes shadcn/ui adaptados ao painel.

## Rodar localmente

Com Node.js 20.19+ (ou uma versão LTS mais recente), execute na pasta do projeto:

```bash
npm ci
npm run dev
```

Abra o endereço informado pelo Vite (normalmente http://localhost:5173/).

`npm run build` verifica o TypeScript e gera o front-end em `dist/`. Para testar esse build localmente, rode `npm run preview`.

## Cotações e dados

O servidor local atende `/api/quote` e consulta a Steam em BRL. Essa rota funciona no modo de desenvolvimento e na prévia do build. Uma hospedagem do front-end precisa servir também essa rota para disponibilizar as cotações.

O inventário, o tema e a última cotação válida ficam no localStorage. O formato é compatível com o app anterior, mas o navegador isola os dados por endereço. Em localhost, o inventário começa vazio.
