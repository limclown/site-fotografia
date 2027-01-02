# Regras de trabalho — Limclown

- Para toda navegação e verificação em navegador, use exclusivamente abas do Codex. Não controle navegadores externos ou aplicativos de navegador nativos. Se a aba do Codex não tiver acesso necessário, informe o bloqueio ou solicite a autenticação nessa aba.
- Preserve o isolamento do projeto Limclown. Use apenas o repositório `limclown/site-fotografia` e os projetos exclusivos do Limclown.
- Revise `MAPA-DO-SITE.md` após mudanças no site e execute `npm run mapa:atualizar`, `npm run mapa:verificar` e os testes antes de publicar.
- Faça auditorias de código localmente. Não envie código do backend, dados privados, credenciais, o mapa do site ou relatórios de auditoria a serviços externos de análise.
- Mantenha `MAPA-DO-SITE.md` e os relatórios de auditoria em `plans/` locais, fora do Git e da publicação. A publicação verifica apenas a impressão digital dos arquivos. Não exponha detalhes internos em respostas de erro da API.
