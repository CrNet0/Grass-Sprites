import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { bindValue, trigger, useValue } from "cs2/api";
import { Button, FloatingButton, Panel, Portal } from "cs2/ui";
import { ModRegistrar } from "cs2/modding";
import grassIcon from "images/grass-white.png";
import brushIcon from "images/grass-sprites-brush.svg";
import pencilIcon from "images/grass-sprites-pencil.svg";
import styles from "./GrassSpritesButton.module.scss";

const bindingGroup = "GrassSprites";
const enabled$ = bindValue<boolean>(bindingGroup, "enabled", false);
const panelVisible$ = bindValue<boolean>(bindingGroup, "panelVisible", false);
const precisionMode$ = bindValue<boolean>(bindingGroup, "precisionMode", false);
const brushRadius$ = bindValue<number>(bindingGroup, "brushRadius", 40);
type PanelPosition = { x: number; y: number };
const panelPosition$ = bindValue<PanelPosition>(bindingGroup, "panelPosition", { x: 40, y: 120 });
const panelResetVersion$ = bindValue<number>(bindingGroup, "panelResetVersion", 0);

const minBrushRadius = 1;
const maxBrushRadius = 250;
const brushRadiusStep = 0.5;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const snapBrushRadius = (value: number) => {
    const snapped = Math.round(value / brushRadiusStep) * brushRadiusStep;
    return clamp(snapped, minBrushRadius, maxBrushRadius);
};

const BrushRadiusSlider = ({ value }: { value: number }) => {
    const trackRef = useRef<HTMLDivElement | null>(null);
    const [dragging, setDragging] = useState(false);
    const percent = ((clamp(value, minBrushRadius, maxBrushRadius) - minBrushRadius) / (maxBrushRadius - minBrushRadius)) * 100;

    const setFromClientX = (clientX: number) => {
        const track = trackRef.current;
        if (!track) {
            return;
        }

        const rect = track.getBoundingClientRect();
        if (rect.width <= 0) {
            return;
        }

        const t = clamp((clientX - rect.left) / rect.width, 0, 1);
        const nextValue = snapBrushRadius(minBrushRadius + t * (maxBrushRadius - minBrushRadius));
        trigger(bindingGroup, "setBrushRadius", nextValue);
    };

    useEffect(() => {
        if (!dragging) {
            return;
        }

        const onMove = (event: MouseEvent) => {
            event.preventDefault();
            setFromClientX(event.clientX);
        };

        const onUp = (event: MouseEvent) => {
            event.preventDefault();
            setDragging(false);
            setFromClientX(event.clientX);
            trigger(bindingGroup, "saveBrushRadius");
        };

        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);

        return () => {
            window.removeEventListener("mousemove", onMove);
            window.removeEventListener("mouseup", onUp);
        };
    }, [dragging]);

    return (
        <div>
            <div
                className={`${styles.sliderTrack} ${dragging ? styles.sliderTrackActive : ""}`}
                onMouseDown={(event) => {
                    event.preventDefault();
                    setDragging(true);
                    setFromClientX(event.clientX);
                }}
            >
                <div className={styles.sliderFillStart} />

                <div ref={trackRef} className={styles.sliderRange}>
                    <div
                        className={styles.sliderFill}
                        style={{ width: `${percent}%` }}
                    />
                    <div
                        className={styles.sliderThumb}
                        style={{ left: `${percent}%` }}
                    />
                </div>
            </div>

            <div className={styles.sliderBounds}>
                <span>{minBrushRadius} m</span>
                <span>{maxBrushRadius} m</span>
            </div>
        </div>
    );
};

const GrassSpritesPanel = () => {
    const enabled = useValue(enabled$);
    const panelVisible = useValue(panelVisible$);
    const precisionMode = useValue(precisionMode$);
    const brushRadius = useValue(brushRadius$);

    // Seriously I cannot describe the pain that went into making positioning work persistently
    // it is actually stupid
    // most of this code is dumb stuff to make it work and I hate how many things needed be done
    const panelPosition = useValue(panelPosition$);
    const panelResetVersion = useValue(panelResetVersion$);
    const [panelPositionReady, setPanelPositionReady] = useState(false);
    const positionInitializedRef = useRef(false);

    useEffect(() => {
        return () => trigger(bindingGroup, "setPointerIsOverPanel", false);
    }, []);

    useEffect(() => {
        if (!enabled || !panelVisible || !panelPositionReady) {
            trigger(bindingGroup, "setPointerIsOverPanel", false);
        }
    }, [enabled, panelVisible, panelPositionReady]);

    useLayoutEffect(() => {
        positionInitializedRef.current = false;
        setPanelPositionReady(false);
    }, [panelResetVersion]);

    useLayoutEffect(() => {
        if (!enabled) {
            return;
        }

        const applyPosition = (panel: HTMLElement) => {
            const maxX = Math.max(0, window.innerWidth - panel.offsetWidth);
            const maxY = Math.max(0, window.innerHeight - panel.offsetHeight);

            const clampedX = clamp(panelPosition.x, 0, maxX);
            const clampedY = clamp(panelPosition.y, 0, maxY);

            panel.style.left = `${clampedX}px`;
            panel.style.top = `${clampedY}px`;

            return { clampedX, clampedY };
        };

        // After initial setup update the live panel without hiding it
        if (positionInitializedRef.current) {
            const panel = document.getElementById("GrassSpritesPanel");

            if (
                panel &&
                panel.offsetWidth > 0 &&
                panel.offsetHeight > 0
            ) {
                const { clampedX, clampedY } = applyPosition(panel);

                if (
                    clampedX !== panelPosition.x ||
                    clampedY !== panelPosition.y
                ) {
                    trigger(bindingGroup, "setPanelPosition", {
                        x: clampedX,
                        y: clampedY,
                    });
                }
            }

            return;
        }

        // Only hide the panel during its first initialization
        setPanelPositionReady(false);

        let frameId = 0;
        let stableFrames = 0;
        let clampSaved = false;

        const initializePosition = () => {
            const panel = document.getElementById("GrassSpritesPanel");

            if (
                !panel ||
                panel.offsetWidth <= 0 ||
                panel.offsetHeight <= 0
            ) {
                frameId = requestAnimationFrame(initializePosition);
                return;
            }

            const { clampedX, clampedY } = applyPosition(panel);

            if (
                panel.style.left === `${clampedX}px` &&
                panel.style.top === `${clampedY}px`
            ) {
                stableFrames++;
            } else {
                stableFrames = 0;
            }

            if (
                !clampSaved &&
                (clampedX !== panelPosition.x ||
                    clampedY !== panelPosition.y)
            ) {
                clampSaved = true;

                trigger(bindingGroup, "setPanelPosition", {
                    x: clampedX,
                    y: clampedY,
                });
            }

            if (stableFrames >= 2) {
                positionInitializedRef.current = true;
                setPanelPositionReady(true);
                return;
            }

            frameId = requestAnimationFrame(initializePosition);
        };

        frameId = requestAnimationFrame(initializePosition);

        return () => {
            if (frameId !== 0) {
                cancelAnimationFrame(frameId);
            }
        };
    }, [enabled, panelPosition.x, panelPosition.y, panelResetVersion]);

    if (!enabled) {
        return null;
    }

    const savePanelPosition = () => {
        requestAnimationFrame(() => {
            const panel = document.getElementById("GrassSpritesPanel");

            if (!panel) {
                return;
            }

            const x = panel.offsetLeft;
            const y = panel.offsetTop;

            if (x === panelPosition.x && y === panelPosition.y) {
                return;
            }

            trigger(bindingGroup, "setPanelPosition", { x, y });
        });
    };

    const radius = Math.round(brushRadius * 10) / 10;
    const panelIsVisible = panelVisible && panelPositionReady;

    return (
        <Portal>
            <div
                className={
                    panelIsVisible
                        ? styles.panelMount
                        : `${styles.panelMount} ${styles.panelMountHidden}`
                }
            >
                <Panel
                    key={panelResetVersion}
                    id="GrassSpritesPanel"
                    draggable
                    initialPosition={{ x: 0.02, y: 0.1 }}
                    header="Grass Sprites"
                    className={styles.brushPanel}
                    contentClassName={styles.panelContent}
                    onClose={() => trigger(bindingGroup, "togglePanel")}
                    onMouseUp={savePanelPosition}
                    onMouseEnter={() => {
                        if (panelPositionReady) {
                            trigger(bindingGroup, "setPointerIsOverPanel", true);
                        }
                    }}
                    onMouseLeave={() =>
                        trigger(bindingGroup, "setPointerIsOverPanel", false)
                    }
                >
                    <div className={styles.modeRow}>
                        <Button
                            variant="default"
                            selected={!precisionMode}
                            className={styles.modeButton}
                            onSelect={() => trigger(bindingGroup, "setNormalBrush")}
                        >
                            <span className={styles.modeButtonContent}>
                                <img src={brushIcon} alt="" />
                                <span>Brush</span>
                            </span>
                        </Button>

                        <Button
                            variant="default"
                            selected={precisionMode}
                            className={styles.modeButton}
                            onSelect={() => trigger(bindingGroup, "setPrecisionBrush")}
                        >
                            <span className={styles.modeButtonContent}>
                                <img src={pencilIcon} alt="" />
                                <span>Precision</span>
                            </span>
                        </Button>
                    </div>

                    <div className={styles.controlBlock}>
                        {!precisionMode ? (
                            <>
                                <div className={styles.labelRow}>
                                    <span>Brush Radius</span>
                                    <span className={styles.valueText}>
                                        {radius.toFixed(1)} m
                                    </span>
                                </div>

                                <BrushRadiusSlider value={brushRadius} />
                            </>
                        ) : (
                            <p className={styles.helpText}>
                                Precision brush edits one mask pixel per stamp.
                            </p>
                        )}
                    </div>
                </Panel>
            </div>
        </Portal>
    );
};

const GrassSpritesButton = () => {
    const enabled = useValue(enabled$);
    const panelVisible = useValue(panelVisible$);

    if (!enabled) {
        return null;
    }

    return (
        <div className={styles.grassSpritesRoot}>
            <FloatingButton
                src={grassIcon}
                tooltipLabel="Grass Sprites"
                selected={panelVisible}
                className={styles.grassSpritesButton}
                onSelect={() => trigger(bindingGroup, "togglePanel")}
            />
        </div>
    );
};

const register: ModRegistrar = (moduleRegistry) => {
    moduleRegistry.append("GameTopLeft", GrassSpritesButton);
    moduleRegistry.append("Game", GrassSpritesPanel);
    moduleRegistry.append("Editor", GrassSpritesPanel);
};

export default register;
