# Hexmap (plugin do Obsidian)

Mapas hex pintados à mão, **um arquivo por mapa** (`.hexmap`). Nada de uma nota por hex.

## Instalar (manual)
1. Copie a pasta `hexmap` (com `main.js`, `manifest.json`, `styles.css`) para `SEU-COFRE/.obsidian/plugins/hexmap/`.
2. Obsidian → Configurações → Plugins da comunidade → recarregue e ative **Hexmap**.

## Usar
- Comando **Criar novo mapa hex** (ou o ícone de hexágono na barra lateral, ou botão direito numa pasta).
- Ferramentas: Selecionar (S), Pincel (B, tamanhos 1–3), Balde (F), Ícone (I), Apagar (E), Mover (H).
- Zoom: roda do mouse ou pinça. Arrastar: botão do meio, botão direito, espaço+arrastar ou Mover. `0` enquadra o mapa.
- Ctrl+Z / Ctrl+Y desfaz e refaz.
- Selecionar um hex: terreno, ícone, cor do ícone, nome no mapa, **nota ligada** (com autocompletar) e notas do mestre.
  Duplo clique (ou Ctrl+clique) abre a nota. Se a nota não existe, o Obsidian cria.
- Renomear ou mover uma nota atualiza os links nos mapas.
- **Exportar PNG** salva `NomeDoMapa.png` ao lado do mapa, sobrescrevendo o anterior (mapas do Leaflet que usam esse PNG continuam funcionando).
- **Configurar**: nome, colunas/linhas, km por hex, lista de terrenos (nome, cor, desenho).
- Barra de baixo: número do hex, terreno e distância até o hex selecionado em hexes e km.

## Mostrar um mapa dentro de uma nota
````
```hexmap
Mapas/Oregon.hexmap
height: 500
```
````
Fica só leitura: arrasta, dá zoom e clicar num hex com link abre a nota.

## Arquivo
JSON legível: uma linha de terreno por linha do mapa, e `features` por número de hex (`"0912": {"icon":"town","label":"Darsburg","link":"Darsburg"}`).
Hexes de topo plano, colunas ímpares deslocadas para baixo, numeração CCLL a partir de 0101.

`examples/Oregon.hexmap` é um rascunho grosseiro da geografia real do Oregon (40×30, 15 km) para servir de base.

## Desenvolver
`npm install`, `npm run build` (gera `main.js`). `npm run harness` + abrir `harness/index.html` roda o editor fora do Obsidian.

## Instalar com BRAT
BRAT → Add Beta plugin → `Exile152/obsidian-hexmap`. (Repo privado: coloque um token do GitHub nas configurações do BRAT, ou deixe o repo público.)

## Publicar nova versão
Suba `version` em `manifest.json` e `package.json`, faça commit e crie uma tag com o mesmo número (ex.: `0.1.1`). O GitHub Actions monta o release com `main.js`, `manifest.json` e `styles.css`.
