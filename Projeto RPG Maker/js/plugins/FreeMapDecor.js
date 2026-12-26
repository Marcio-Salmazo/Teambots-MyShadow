
/*:
 * @target MZ
 * @plugindesc Sistema de decoração livre para mapas com posicionamento, camadas e gravação automática.
 *
 * @command add
 * @text Adicionar decoração
 *
 * @arg id
 * @text ID
 * @type string
 * @default cama
 *
 * @arg image
 * @text Imagem em img/pictures
 * @type file
 * @dir img/pictures/
 *
 * @arg x
 * @text Posição X
 * @type number
 * @decimals 2
 * @default 10
 *
 * @arg y
 * @text Posição Y
 * @type number
 * @decimals 2
 * @default 8
 *
 * @arg scaleX
 * @text Escala X (%)
 * @type number
 * @default 100
 *
 * @arg scaleY
 * @text Escala Y (%)
 * @type number
 * @default 100
 *
 * @arg opacity
 * @text Opacidade
 * @type number
 * @default 255
 *
 * @arg layer
 * @text Camada de profundidade
 * @type number
 * @default 3
 *
 * @command remove
 * @text Remover decoração
 *
 * @arg id
 * @text ID
 * @type string
 * @default cama
 *
 * @command clear
 * @text Limpar decorações do mapa
 */

(() => {
    "use strict";

    const PLUGIN = "FreeMapDecor";

    Input.keyMapper[118] = "freeMapDecorEdit";

    function decorations() {
        $gameSystem._freeMapDecorations ??= {};

        const mapId = $gameMap.mapId();

        $gameSystem._freeMapDecorations[mapId] ??= {};

        return $gameSystem._freeMapDecorations[mapId];
    }

    function refresh() {
        const scene = SceneManager._scene;

        if (scene instanceof Scene_Map && scene._spriteset) {
            scene._spriteset.refreshFreeMapDecorations();
        }
    }

    function eventCommandSource(interpreter) {
        const eventId = interpreter?._eventId || 0;

        const event = eventId > 0
            ? $gameMap.event(eventId)
            : null;

        return {
            mapId: $gameMap.mapId(),
            eventId,

            pageIndex: event &&
                Number.isInteger(event._pageIndex)
                ? event._pageIndex
                : 0,

            commandIndex: Number.isInteger(interpreter?._index)
                ? interpreter._index
                : -1
        };
    }

    // =====================================================
    // COMANDO: ADICIONAR DECORAÇÃO
    // =====================================================

    PluginManager.registerCommand(
        PLUGIN,
        "add",
        function(args) {

            const id = String(args.id || "");
            const image = String(args.image || "");

            if (!id || !image) return;

            decorations()[id] = {
                id,
                image,

                x: Number(args.x || 0),
                y: Number(args.y || 0),

                scaleX: Number(args.scaleX || 100) / 100,
                scaleY: Number(args.scaleY || 100) / 100,

                opacity: Number(args.opacity ?? 255),

                layer: Number(args.layer ?? 3),

                source: eventCommandSource(this)
            };

            refresh();
        }
    );

    // =====================================================
    // COMANDO: REMOVER DECORAÇÃO
    // =====================================================

    PluginManager.registerCommand(
        PLUGIN,
        "remove",
        args => {

            delete decorations()[String(args.id || "")];

            refresh();
        }
    );

    // =====================================================
    // COMANDO: LIMPAR DECORAÇÕES
    // =====================================================

    PluginManager.registerCommand(
        PLUGIN,
        "clear",
        () => {

            $gameSystem._freeMapDecorations[$gameMap.mapId()] = {};

            refresh();
        }
    );

    // =====================================================
    // LOCALIZAR PASTA DATA
    // =====================================================

    function findProjectDataDirectory() {

        if (!Utils.isNwjs()) {
            throw new Error(
                "A gravação automática só funciona no teste desktop do RPG Maker."
            );
        }

        const fs = require("fs");
        const path = require("path");

        const filename =
            `Map${String($gameMap.mapId()).padStart(3, "0")}.json`;

        const mainDir = path.dirname(process.mainModule.filename);

        const candidates = [
            path.resolve(process.cwd(), "data"),
            path.resolve(mainDir, "../data"),
            path.resolve(mainDir, "../../data"),
            path.resolve(mainDir, "data")
        ];

        for (const dir of candidates) {

            const mapPath = path.join(dir, filename);

            if (fs.existsSync(mapPath)) {
                return { fs, path, mapPath };
            }
        }

        throw new Error(
            `Não encontrei ${filename} na pasta data do projeto.`
        );
    }

    // =====================================================
    // SALVAR COORDENADAS NO JSON DO MAPA
    // =====================================================

    function saveDecorationCoordinatesToMap() {

        const { fs, mapPath } = findProjectDataDirectory();

        const mapJson = JSON.parse(
            fs.readFileSync(mapPath, "utf8")
        );

        let updated = 0;

        const notUpdated = [];

        for (const data of Object.values(decorations())) {

            const source = data.source;

            if (
                !source ||
                source.mapId !== $gameMap.mapId() ||
                !source.eventId ||
                source.commandIndex < 0
            ) {

                notUpdated.push(
                    `${data.id} (origem do evento não identificada)`
                );

                continue;
            }

            const eventData = mapJson.events?.[source.eventId];

            const page = eventData?.pages?.[source.pageIndex];

            const list = page?.list;

            if (!list) {

                notUpdated.push(
                    `${data.id} (evento/página não encontrado)`
                );

                continue;
            }

            let command = list[source.commandIndex];

            const matches = cmd =>
                cmd?.code === 357 &&
                cmd.parameters?.[0] === PLUGIN &&
                cmd.parameters?.[1] === "add" &&
                String(cmd.parameters?.[3]?.id || "") ===
                    String(data.id);

            if (!matches(command)) {
                command = list.find(matches);
            }

            if (!command) {

                notUpdated.push(
                    `${data.id} (comando Adicionar decoração não encontrado)`
                );

                continue;
            }

            const args = command.parameters[3];

            args.x = Number(data.x.toFixed(2)).toString();

            args.y = Number(data.y.toFixed(2)).toString();

            updated++;
        }

        if (updated > 0) {

            const backupPath =
                `${mapPath}.freemapdecor.bak`;

            if (!fs.existsSync(backupPath)) {
                fs.copyFileSync(mapPath, backupPath);
            }

            const tempPath =
                `${mapPath}.freemapdecor.tmp`;

            fs.writeFileSync(
                tempPath,
                JSON.stringify(mapJson),
                "utf8"
            );

            fs.renameSync(tempPath, mapPath);
        }

        return {
            updated,
            notUpdated,
            mapPath
        };
    }

    // =====================================================
    // CRIAR CAMADA DE DECORAÇÃO
    // =====================================================

    const createLower =
        Spriteset_Map.prototype.createLowerLayer;

    Spriteset_Map.prototype.createLowerLayer = function() {

        createLower.call(this);

        this._freeMapDecorationSprites = [];

        this._freeMapDecorEditMode = false;

        this._freeMapDecorSelected = null;

        this._freeMapDecorDragging = false;

        this._freeMapDecorDragOffset = null;

        this.refreshFreeMapDecorations();
    };

    // =====================================================
    // ATUALIZAR SPRITES
    // =====================================================

    Spriteset_Map.prototype.refreshFreeMapDecorations = function() {

        if (!this._tilemap) return;

        for (const sprite of this._freeMapDecorationSprites) {

            this._tilemap.removeChild(sprite);

            sprite.bitmap = null;
        }

        this._freeMapDecorationSprites = [];

        for (const data of Object.values(decorations())) {

            const sprite = new Sprite();

            sprite.anchor.set(0.5, 1);

            sprite.bitmap = ImageManager.loadPicture(data.image);

            sprite.scale.set(data.scaleX, data.scaleY);

            sprite.opacity = data.opacity;

            sprite._decorData = data;

            sprite.z = Number(data.layer ?? 3);

            this._tilemap.addChild(sprite);

            this._freeMapDecorationSprites.push(sprite);
        }

        this.updateFreeMapDecorationPositions();
    };

    // =====================================================
    // POSICIONAMENTO E PROFUNDIDADE
    // =====================================================

    Spriteset_Map.prototype.updateFreeMapDecorationPositions = function() {

        for (const sprite of this._freeMapDecorationSprites || []) {

            const d = sprite._decorData;

            sprite.x =
                $gameMap.adjustX(d.x) * $gameMap.tileWidth()
                + $gameMap.tileWidth() / 2;

            sprite.y =
                $gameMap.adjustY(d.y) * $gameMap.tileHeight()
                + $gameMap.tileHeight();

            // Camada manual definida no evento.
            sprite.z = Number(d.layer ?? 3);
        }
    };

    // =====================================================
    // ATIVAR / DESATIVAR EDIÇÃO COM F7
    // =====================================================

    Spriteset_Map.prototype.toggleFreeMapDecorEdit = function() {

        const wasEditing = this._freeMapDecorEditMode;

        this._freeMapDecorEditMode = !this._freeMapDecorEditMode;

        this._freeMapDecorSelected = null;

        this._freeMapDecorDragging = false;

        this._freeMapDecorDragOffset = null;

        console.log(
            "Modo de decoração:",
            this._freeMapDecorEditMode
                ? "ATIVADO"
                : "DESATIVADO"
        );

        if (wasEditing) {

            try {

                const result =
                    saveDecorationCoordinatesToMap();

                let message =
                    `Gravação concluída!\nObjetos atualizados: ${result.updated}.`;

                if (result.notUpdated.length) {

                    message +=
                        "\n\nNão atualizados:\n" +
                        result.notUpdated.join("\n");
                }

                window.alert(message);

            } catch (error) {

                console.error(
                    "[FreeMapDecor] Erro ao salvar coordenadas:",
                    error
                );

                window.alert(
                    "Não foi possível gravar as coordenadas no arquivo do mapa.\n\n" +
                    error.message +
                    "\n\nConsulte o console (F8) para mais detalhes."
                );
            }
        }
    };

    // =====================================================
    // ARRASTAR SPRITES COM O MOUSE
    // =====================================================

    Spriteset_Map.prototype.updateFreeMapDecorMouse = function() {

        if (!this._freeMapDecorEditMode) return;

        if (TouchInput.isTriggered()) {

            let selected = null;

            for (
                const sprite of
                [...this._freeMapDecorationSprites].reverse()
            ) {

                if (!sprite.bitmap || !sprite.bitmap.isReady()) {
                    continue;
                }

                if (
                    sprite.getBounds().contains(
                        TouchInput.x,
                        TouchInput.y
                    )
                ) {

                    selected = sprite;

                    break;
                }
            }

            this._freeMapDecorSelected = selected;

            this._freeMapDecorDragging = !!selected;

            if (selected) {

                const point = new PIXI.Point(
                    TouchInput.x,
                    TouchInput.y
                );

                this._tilemap.worldTransform.applyInverse(
                    point,
                    point
                );

                this._freeMapDecorDragOffset = {

                    x: selected.x - point.x,

                    y: selected.y - point.y
                };
            }
        }

        if (
            this._freeMapDecorDragging &&
            TouchInput.isPressed()
        ) {

            const point = new PIXI.Point(
                TouchInput.x,
                TouchInput.y
            );

            this._tilemap.worldTransform.applyInverse(
                point,
                point
            );

            const sprite = this._freeMapDecorSelected;

            const data = sprite._decorData;

            const offset =
                this._freeMapDecorDragOffset ||
                { x: 0, y: 0 };

            const localX = point.x + offset.x;

            const localY = point.y + offset.y;

            const tw = $gameMap.tileWidth();

            const th = $gameMap.tileHeight();

            sprite.x = localX;

            sprite.y = localY;

            data.x =
                $gameMap.displayX() +
                (localX - tw / 2) / tw;

            data.y =
                $gameMap.displayY() +
                (localY - th) / th;
        }

        if (TouchInput.isReleased()) {

            this._freeMapDecorDragging = false;

            this._freeMapDecorDragOffset = null;
        }
    };

    // =====================================================
    // ATUALIZAÇÃO PRINCIPAL
    // =====================================================

    const _Spriteset_Map_update =
        Spriteset_Map.prototype.update;

    Spriteset_Map.prototype.update = function() {

        _Spriteset_Map_update.call(this);

        if (Input.isTriggered("freeMapDecorEdit")) {

            this.toggleFreeMapDecorEdit();
        }

        if (this._freeMapDecorEditMode) {

            this.updateFreeMapDecorMouse();

        } else {

            this.updateFreeMapDecorationPositions();
        }
    };

})();
