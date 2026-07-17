using Colossal.UI.Binding;
using Game;
using Game.Input;
using Game.UI;
using UnityEngine;
using Unity.Mathematics;

namespace GrassSprites {
    /// <summary>
    /// Bridge for the GrassSprites top-left button and React/Coherent brush panel UI.
    /// </summary>
    public partial class GrassSpritesUISystem : UISystemBase {
        public const string kBindingGroup = "GrassSprites";

        public override GameMode gameMode => GameMode.GameOrEditor;

        private ValueBinding<bool> m_EnabledBinding;
        private ValueBinding<bool> m_PanelVisibleBinding;
        private ValueBinding<bool> m_PrecisionModeBinding;
        private ValueBinding<float> m_BrushRadiusBinding;
        private ValueBinding<float2> m_PanelPositionBinding;
        private ValueBinding<int> m_PanelResetVersionBinding;

        private static bool s_PointerOverPanel;
        private static GrassSpritesUISystem s_Instance;


        protected override void OnCreate() {
            base.OnCreate();
            s_Instance = this;

            AddBinding(m_EnabledBinding = new ValueBinding<bool>(
                kBindingGroup,
                "enabled",
                Mod.Settings?.Enabled ?? true
            ));

            AddBinding(m_PanelVisibleBinding = new ValueBinding<bool>(
                kBindingGroup,
                "panelVisible",
                (Mod.Settings?.Enabled ?? false) && (Mod.Settings?.BrushPanelVisible ?? false)
            ));

            AddBinding(m_PrecisionModeBinding = new ValueBinding<bool>(
                kBindingGroup,
                "precisionMode",
                Mod.Settings?.PrecisionDabMode ?? false
            ));

            AddBinding(m_BrushRadiusBinding = new ValueBinding<float>(
                kBindingGroup,
                "brushRadius",
                Mod.Settings?.PaintRadiusMeters ?? 40f
            ));

            AddBinding(m_PanelPositionBinding = new ValueBinding<float2>(
                kBindingGroup,
                "panelPosition",
                Mod.Settings?.BrushPanelPosition ?? Setting.kDefaultBrushPanelPosition
            ));

            AddBinding(m_PanelResetVersionBinding = new ValueBinding<int>(
                kBindingGroup,
                "panelResetVersion",
                0
            ));

            AddBinding(new TriggerBinding(kBindingGroup, "togglePanel", TogglePanel));
            AddBinding(new TriggerBinding(kBindingGroup, "setNormalBrush", SetNormalBrush));
            AddBinding(new TriggerBinding(kBindingGroup, "setPrecisionBrush", SetPrecisionBrush));
            AddBinding(new TriggerBinding<float>(kBindingGroup, "setBrushRadius", SetBrushRadius));
            AddBinding(new TriggerBinding(kBindingGroup, "saveBrushRadius", SaveBrushRadius));
            AddBinding(new TriggerBinding<float2>(kBindingGroup, "setPanelPosition", SetPanelPosition));
            AddBinding(new TriggerBinding<bool>(kBindingGroup, "setPointerIsOverPanel", SetPointerIsOverPanel));
        }


        protected override void OnDestroy() {
            if (s_Instance == this) {
                s_Instance = null;
            }

            base.OnDestroy();
        }

        protected override void OnUpdate() {
            base.OnUpdate();
            UpdateBindings();
        }

        private void TogglePanel() {
            var settings = Mod.Settings;

            if (settings == null || !settings.Enabled) {
                UpdateBindings(force: true);
                return;
            }

            if (GrassSpritesRuntime.Instance != null) {
                GrassSpritesRuntime.Instance.ToggleBrushPanel("native UI");
            }
            else {
                settings.BrushPanelVisible = !settings.BrushPanelVisible;
                settings.BrushToolActive = settings.BrushPanelVisible;
            }

            UpdateBindings(force: true);
        }

        private void SetNormalBrush() {
            if (Mod.Settings == null) {
                return;
            }

            Mod.Settings.PrecisionDabMode = false;
            Mod.Settings.ApplyAndSave();
            UpdateBindings(force: true);
        }

        private void SetPrecisionBrush() {
            if (Mod.Settings == null) {
                return;
            }

            Mod.Settings.PrecisionDabMode = true;
            Mod.Settings.ApplyAndSave();
            UpdateBindings(force: true);
        }

        private void SetBrushRadius(float radius) {
            if (Mod.Settings == null) {
                return;
            }

            Mod.Settings.PaintRadiusMeters = Mathf.Clamp(radius, 1f, 250f);
            UpdateBindings(force: true);
        }

        private void SaveBrushRadius() {
            Mod.Settings?.ApplyAndSave();
        }

        private void SetPanelPosition(float2 position) {
            var settings = Mod.Settings;

            if (settings == null) {
                return;
            }

            settings.BrushPanelPosition = new float2(
                Mathf.Max(0f, position.x),
                Mathf.Max(0f, position.y)
            );
            settings.ApplyAndSave();

            UpdateBindings(force: true);
        }

        public static void ResetPanelPositionToDefault() {
            var settings = Mod.Settings;

            if (settings == null) {
                return;
            }

            settings.BrushPanelPosition = Setting.kDefaultBrushPanelPosition;
            settings.ApplyAndSave();

            if (s_Instance != null) {
                s_Instance.m_PanelPositionBinding.Update(Setting.kDefaultBrushPanelPosition);
                s_Instance.m_PanelResetVersionBinding.Update(
                    s_Instance.m_PanelResetVersionBinding.value + 1
                );
            }
        }

        public static void SetPointerOverPanel(bool pointerOverPanel) {
            s_PointerOverPanel = pointerOverPanel;
        }

        public static bool ShouldIgnoreBrushInput() {
            if (s_PointerOverPanel) {
                return true;
            }

            return InputManager.instance != null && InputManager.instance.mouseOverUI;
        }

        private void SetPointerIsOverPanel(bool pointerOverPanel) {
            SetPointerOverPanel(pointerOverPanel);
        }

        private void UpdateBindings(bool force = false) {
            var settings = Mod.Settings;
            var enabled = settings?.Enabled ?? false;
            var visible = enabled && (settings?.BrushPanelVisible ?? false);
            var precision = settings?.PrecisionDabMode ?? false;
            var radius = settings?.PaintRadiusMeters ?? 40f;
            var panelPosition = settings?.BrushPanelPosition ?? Setting.kDefaultBrushPanelPosition;

            if (force || m_EnabledBinding.value != enabled) {
                m_EnabledBinding.Update(enabled);
            }

            if (force || m_PanelVisibleBinding.value != visible) {
                m_PanelVisibleBinding.Update(visible);
            }

            if (force || m_PrecisionModeBinding.value != precision) {
                m_PrecisionModeBinding.Update(precision);
            }

            if (force || Mathf.Abs(m_BrushRadiusBinding.value - radius) > 0.01f) {
                m_BrushRadiusBinding.Update(radius);
            }

            if (force || !m_PanelPositionBinding.value.Equals(panelPosition)) {
                m_PanelPositionBinding.Update(panelPosition);
            }
        }
    }
}
