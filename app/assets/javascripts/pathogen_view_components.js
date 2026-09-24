// Import all Pathogen controllers for the host application bundle
import TabsController from "pathogen_view_components/tabs_controller";
import TooltipController from "pathogen_view_components/tooltip_controller";
import DisclosureController from "pathogen_view_components/disclosure_controller";
import DataGridController from "pathogen_view_components/data_grid_controller";
import SidebarController from "pathogen_view_components/sidebar_controller";
import ToolbarController from "pathogen_view_components/toolbar_controller";
import AvatarController from "pathogen_view_components/avatar_controller";
import CopyableValueController from "pathogen_view_components/copyable_value_controller";
import ToastController from "pathogen_view_components/toast_controller";
import ToasterController from "pathogen_view_components/toaster_controller";
import ToastSettingsController from "pathogen_view_components/toast_settings_controller";

function registerPathogenControllers(application) {
  if (!application || typeof application.register !== "function") {
    console.error("[pathogen] Invalid Stimulus application instance");
    return;
  }

  application.register("pathogen--tabs", TabsController);
  application.register("pathogen--tooltip", TooltipController);
  application.register("pathogen--disclosure", DisclosureController);
  application.register("pathogen--data-grid", DataGridController);
  application.register("pathogen--sidebar", SidebarController);
  application.register("pathogen--toolbar", ToolbarController);
  application.register("pathogen--avatar", AvatarController);
  application.register("pathogen--copyable-value", CopyableValueController);
  application.register("pathogen--toast", ToastController);
  application.register("pathogen--toaster", ToasterController);
  application.register("pathogen--toast-settings", ToastSettingsController);

  if (import.meta.env?.DEV) {
    // eslint-disable-next-line no-console
    console.debug("[pathogen] Registered 11 Stimulus controllers");
  }
}

export {
  TabsController,
  TooltipController,
  DisclosureController,
  DataGridController,
  SidebarController,
  ToolbarController,
  AvatarController,
  CopyableValueController,
  ToastController,
  ToasterController,
  ToastSettingsController,
  registerPathogenControllers,
};
