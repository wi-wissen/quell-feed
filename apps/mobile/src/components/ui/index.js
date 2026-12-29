import AppIcon from '../AppIcon.vue'
import AppButton from './AppButton.vue'
import AppDialog from './AppDialog.vue'
import AppPage from './AppPage.vue'
import AppSpinner from './AppSpinner.vue'
import ChoiceRow from './ChoiceRow.vue'
import FormField from './FormField.vue'
import IconButton from './IconButton.vue'
import SegmentedControl from './SegmentedControl.vue'
import SettingsGroup from './SettingsGroup.vue'
import SettingsRow from './SettingsRow.vue'

const PARTS = {
  AppIcon,
  AppButton,
  AppDialog,
  AppPage,
  AppSpinner,
  ChoiceRow,
  FormField,
  IconButton,
  SegmentedControl,
  SettingsGroup,
  SettingsRow,
}

/** The parts nearly every page is made of, known everywhere without an import. */
export function installUi(app) {
  for (const [name, component] of Object.entries(PARTS)) app.component(name, component)
}
