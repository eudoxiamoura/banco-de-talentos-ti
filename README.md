# Banco de Talentos · Egressos de TI · IFRO Campus Ariquemes

Site estático (GitHub Pages) com os egressos do curso técnico em Informática que procuram emprego.

- `index.html` é a página pública, para a comunidade.
- `dados/egressos.json` guarda a lista publicada. Não contém e-mail nem telefone.
- `apps-script/Codigo.gs` roda no Google, preso à planilha de respostas. Ele publica no site as respostas do formulário e cuida da reconfirmação por e-mail.

## Publicar no GitHub Pages
1. Envie estes arquivos para o repositório, na branch `main`.
2. Em Settings › Pages, escolha "Deploy from a branch", a branch `main` e a pasta `/ (root)`.
3. O site fica em `https://SEU-USUARIO.github.io/NOME-DO-REPOSITORIO/`.

## Instalar a automação na planilha
1. Crie um token em GitHub › Settings › Developer settings › Fine-grained tokens:
   - Repository access: somente este repositório.
   - Permissions: Contents, Read and write.
2. Abra a planilha de respostas e vá em Extensões › Apps Script.
3. Apague o conteúdo de `Código.gs` e cole o de `apps-script/Codigo.gs`. Salve.
4. Publique a página de resposta dos e-mails: Implantar › Nova implantação › tipo "App da Web", com "Executar como: eu" e "Quem pode acessar: qualquer pessoa". Copie a URL que termina em `/exec`.
5. Em Configurações do projeto (engrenagem) › Propriedades do script, adicione:
   - `GITHUB_REPO`: `usuario/repositorio`
   - `GITHUB_TOKEN`: o token do passo 1
   - `WEBAPP_URL`: a URL do passo 4
6. Volte ao editor, escolha a função `instalar` e clique em Executar. Autorize o acesso quando o Google pedir.
7. Para ver como o e-mail de reconfirmação chega, rode `testarEmail`. Ele vai para o seu e-mail, e os botões não alteram nada.

## Como funciona
- **Cadastro**: toda resposta nova do formulário aparece no site em poucos minutos. Edições ou exclusões feitas à mão na planilha entram na sincronização de hora em hora.
- **Reconfirmação**: todo dia, às 8h, o script manda e-mail a quem está há 90 dias sem confirmar interesse, contando do cadastro ou da última confirmação. O e-mail tem dois botões, "Ainda procuro oportunidade" e "Já estou empregado(a) / quero sair". Quem escolhe sair deixa a página pública na hora. Quem não responde em 30 dias também sai. Se a pessoa preencher o formulário de novo, ela volta.
- O andamento da reconfirmação fica na aba "Reconfirmação" da planilha, que não vai para o site.

## Manutenção
- Se o token expirar, o Google manda e-mail avisando que o acionador falhou. Nesse caso, crie um token novo e troque `GITHUB_TOKEN`.
- Se você alterar o código do script, faça Implantar › Gerenciar implantações › editar › Nova versão, para que a página de resposta use o código novo.
