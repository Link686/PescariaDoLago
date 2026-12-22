# 🎣 Pescaria do Lago 3D

Jogo de pesca em 3D que roda direto no navegador (Three.js), inspirado nos minigames clássicos de pesca: lançar, provocar o peixe, fisgar no tempo certo e vencer a luta.

## Recursos

- **3D no navegador**: lago, doca, loja, vegetação, água com reflexo, sombras, peixes animados.
- **Até 4 jogadores em tela dividida** (teclado + até 4 controles). Com 3 jogadores, o 4º quadro mostra a vista do lago.
- **Controle** (Xbox/PlayStation/genérico, via Gamepad API), com **vibração** nas beliscadas, mordidas e na tensão da linha.
- **8 espécies**: Lambari, Tilápia, Traíra, Tucunaré, Bagre, Pintado, Dourado e o lendário **Pirarucu Ancião**. Cada uma tem habitat, profundidade, isca preferida, desconfiança, força, fôlego e saltos diferentes.
- **Recordes de tamanho** por espécie e **ranking** dos maiores peixes (salvos no navegador).
- **Loja**: compre ou alugue (5 min) varas e iscas com o dinheiro ganho pescando. Os bônus são moderados: o jogo continua difícil.
- **Som**: efeitos sintetizados (respingo, carretel, linha correndo, mordida, linha arrebentando, fanfarra), ambiente com pássaros e música tranquila. `M` liga/desliga a música.

## Como pescar

1. **Lance**: segure Espaço / A, leve o círculo com o analógico (WASD) para onde quiser — até o alcance da linha — e solte. Círculo vermelho = fora d'água.
2. **Atraia**: depois do lançamento a câmera vai para a isca — desvie a isca para os lados com o analógico (A/D) enquanto recolhe, recolha devagar e dê puxões na vara (S/F/clique direito, X/RB ou puxar o analógico para baixo). Alguns peixes ficam **rondando** a isca (um puxão pode provocar o ataque, ou eles desistem); outros **atacam de uma vez**, mesmo com a isca em movimento. Isca parada demais ou rápida demais espanta peixes desconfiados. Peixes de fundo (Bagre, Pintado) só mordem isca **afundante**.
3. **Fisgue** só na **mordida de verdade** (aparece `!` e o controle vibra forte). Puxar durante as beliscadas costuma espantar o peixe.
4. **Lute**:
   - enquanto o peixe tem força, use **só o analógico**: empurre **para onde o peixe está indo** (a seta mostra a direção: lados, frente ou trás);
   - empurrar para o lado contrário ou recolher com o peixe forte faz a tensão subir e a linha arrebentar;
   - ao trocar de direção o peixe pode **saltar** para fora da água;
   - quando o peixe **saltar**, solte o analógico;
   - o peixe nada em **círculos** ao seu redor, abrindo o raio aos poucos, então a seta sempre mostra para que lado ele vai;
   - quando ele **cansar**, aparece o botão de **recolher**: traga o peixe até você. Se parar de recolher, ele recupera o fôlego e volta a brigar;
   - todo peixe briga **pelo menos 2 vezes** (o lendário, 3): no meio do caminho ele volta a correr e você precisa cansá-lo de novo;
   - se o peixe vier na sua direção e a linha ficar frouxa, recolha rápido ou o anzol escapa.

## Controles

| Ação | Teclado + mouse | Controle (Xbox / PlayStation / Switch) |
|---|---|---|
| Andar (relativo à câmera) | W A S D | Analógico esquerdo |
| Correr (segurar) | Shift | B · ○ · A ou clicar o analógico esquerdo |
| Câmera / mirar | Mouse (clique na tela) ou setas | Analógico direito |
| Lançar (segurar e soltar) | Espaço / clique | RT · R2 · ZR |
| Recolher | Espaço (Shift = devagar) | RT · R2 · ZR (analógico) |
| Puxar a vara / fisgar | F, S ou clique direito | X · □ · Y, ombros ou analógico para trás |
| Vara na luta | W A S D (siga a seta) | Analógico esquerdo (siga a seta) |
| Trocar isca | Tab | Y · △ · X |
| Loja | E | A · ✕ · B |
| Recolher tudo | Q | B · ○ · A |
| Caderno · Pausa | R · Esc | Select · Start |

Os ícones dos botões na tela mudam conforme o controle conectado (Xbox, PlayStation ou Switch).

No menu inicial, cada jogador entra apertando qualquer botão no seu controle (ou **Enter** no teclado) e pode editar o próprio nome. O dinheiro e os itens comprados ficam salvos por nome.

## Rodar localmente

Os módulos ES precisam de um servidor HTTP (não funciona abrindo o arquivo direto):

```powershell
python -m http.server 8000
```

Depois abra http://localhost:8000.

## Publicar no GitHub Pages

1. Crie um repositório no GitHub e envie estes arquivos (`index.html` na raiz).
2. Em **Settings → Pages**, escolha *Deploy from a branch*, branch `main`, pasta `/ (root)`.
3. O jogo fica em `https://SEU-USUARIO.github.io/NOME-DO-REPO/`.

Não há etapa de build: o Three.js é carregado da CDN jsDelivr.
