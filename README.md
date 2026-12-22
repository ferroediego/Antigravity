# CHAINED UP! (V1)

Jogo 3D de escalada vertical em terceira pessoa — uma mistura de *Only Up!* com *Chained Together*, feito em **React + TypeScript + Vite + Three.js + Tailwind CSS** e empacotado para Android com **Capacitor**.

## Recursos da V1 (0m–200m)
- **Modos de Escalada:** `Solo` (sem Bot e sem corrente no loop para economia máxima de CPU) e `Corrente + Bot` (corrente de 5m com resgate mútuo).
- **Dificuldade:** `Modo Treino` (checkpoints automáticos a cada 50m + retorno rápido) e `Modo Raiz` (sem checkpoints).
- **8 Pegadinhas/Armadilhas:** Piso Falso, Plataforma Temporizada, Trampolim Enganoso (útil vs. troll), Barra Giratória, Esteira Rolante, Zona de Vento Intermitente, Plataforma Gangorra e Bloco Cadente.
- **Otimização Mobile-First:** Pixel ratio limitado (`1.0x` Ultra-Leve / `1.5x` Balanceado), sem shadow maps dinâmicos (blob shadows via raycast analítico), `InstancedMesh` e culling por altitude (`±60m`, arquitetura escalável até `1.000m`).
- **Controles:** Touch (joystick flutuante + arrastar câmera + botões `PULAR`, `CORRER`, `PUXAR`), Gamepad Bluetooth (Xbox/genérico com deadzone `0.15`) e fallback Teclado/Mouse (`WASD`, `Espaço`, `Shift`, `F/C`, `Esc`, `R`).
- **Áudio Procedural:** Efeitos via Web Audio API com botão de mudo.

## Comandos
```bash
npm install
npm run dev      # Servidor local de desenvolvimento
npm test         # Testes de alcançabilidade (≥20% margem) e física
npm run build    # Build otimizado de produção
```

## Build Android (APK)
```bash
npm run build
npx cap sync android
cd android && ./gradlew assembleDebug
```
O APK pronto para instalação fica em `android/app/build/outputs/apk/debug/app-debug.apk`.
