
/*:
 * @target MZ
 * @plugindesc Mantém a última orientação horizontal da Lucy.
 */

(() => {
    "use strict";

    const proto = window.FrameMaster?.Game_FrameMaster?.prototype;

    if (!proto || typeof proto._autoDirectionSuffix !== "function") {
        console.error("[PlayerSideScroller] Não foi possível acessar o FrameMaster.");
        return;
    }

    const original = proto._autoDirectionSuffix;

    proto._autoDirectionSuffix = function(ch) {

        // Não altera eventos ou outros personagens.
        if (ch !== $gamePlayer) {
            return original.call(this, ch);
        }

        // Orientação horizontal inicial.
        if (!ch._lucyFacing) {
            ch._lucyFacing = ch.direction() === 4 ? "Left" : "Right";
        }

        let dx = 0;
        let dy = 0;

        if (ch.isMoving()) {
            if (Number.isFinite(ch._x) && Number.isFinite(ch._realX)) {
                dx = ch._x - ch._realX;
            }

            if (Number.isFinite(ch._y) && Number.isFinite(ch._realY)) {
                dy = ch._y - ch._realY;
            }
        }

        // Movimento horizontal ou diagonal atualiza a orientação.
        if (dx < 0) {
            ch._lucyFacing = "Left";
        } else if (dx > 0) {
            ch._lucyFacing = "Right";
        } else {
            // Fallback para movimento sem vetor horizontal.
            const d = ch.direction();

            if (d === 4) ch._lucyFacing = "Left";
            if (d === 6) ch._lucyFacing = "Right";
        }

        // Vertical mantém a última orientação horizontal.
        return ch._lucyFacing;
    };

    console.log("[PlayerSideScroller] Orientação horizontal configurada.");
})();
