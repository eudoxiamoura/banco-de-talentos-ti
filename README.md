# Banco de Talentos · Egressos de TI · IFRO Campus Ariquemes

Site estático (GitHub Pages) com os egressos do curso técnico em Informática que procuram emprego.

- `index.html` é a página pública, para a comunidade.
- `coordenacao/` é o painel da coordenação. Ele importa o CSV da planilha, registra a conferência no LinkedIn e publica a lista.
- `dados/egressos.json` guarda a lista publicada. Não contém e-mail nem telefone.

## Publicar no GitHub Pages
1. Envie estes arquivos para o repositório, na branch `main`.
2. Em Settings › Pages, escolha "Deploy from a branch", a branch `main` e a pasta `/ (root)`.
3. O site fica em `https://SEU-USUARIO.github.io/NOME-DO-REPOSITORIO/` e o painel em `.../coordenacao/`.

## Token do painel
Crie o token em GitHub › Settings › Developer settings › Fine-grained tokens, com estas opções:
- Repository access: somente este repositório.
- Permissions: Contents, Read and write.

Cole o token no painel. Ele fica salvo só no navegador de quem colou.
