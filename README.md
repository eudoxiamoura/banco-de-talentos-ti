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

## Importação automática do formulário
O script `apps-script/Codigo.gs` publica no site cada resposta nova do formulário, sem passar pelo painel.
1. Abra a planilha de respostas e vá em Extensões › Apps Script.
2. Apague o conteúdo de `Código.gs` e cole o de `apps-script/Codigo.gs`. Salve.
3. Em Configurações do projeto (engrenagem) › Propriedades do script, adicione:
   - `GITHUB_REPO`: `usuario/repositorio`
   - `GITHUB_TOKEN`: um token criado como na seção acima.
4. Volte ao editor, escolha a função `instalar` e clique em Executar. Autorize o acesso quando o Google pedir.

5. Publique a página de resposta dos e-mails: Implantar › Nova implantação › tipo "App da Web", com "Executar como: eu" e "Quem pode acessar: qualquer pessoa". Copie a URL que termina em `/exec`.
6. Em Propriedades do script, adicione `WEBAPP_URL` com essa URL.
7. Rode `instalar` de novo para criar o acionador diário e autorizar o envio de e-mails. Para ver como a mensagem chega, rode `testarEmail`. Ela vai para o seu e-mail, e os botões não alteram nada.

Depois disso, toda resposta nova aparece no site em poucos minutos.

### Reconfirmação dos egressos
Todo dia, às 8h, o script manda e-mail a quem está há 90 dias sem confirmar interesse, contando do cadastro ou da última confirmação. O e-mail tem dois botões, "Ainda procuro oportunidade" e "Já estou empregado(a) / quero sair". Quem escolhe sair deixa a página pública na hora. Quem não responde em 30 dias também sai. Se a pessoa preencher o formulário de novo, ela volta.

O andamento fica na aba "Reconfirmação" da planilha, que não vai para o site. Se você alterar o código depois, faça Implantar › Gerenciar implantações › editar › Nova versão, para que a página de resposta use o código novo. Edições ou exclusões feitas à mão na planilha entram na sincronização de hora em hora. Se o token expirar, o Google manda e-mail avisando que o acionador falhou. Nesse caso, crie um token novo e troque `GITHUB_TOKEN`.
