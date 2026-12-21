// shell/renderer/dialogs/builtIns.ts — components of the shell's own `shell.dialogs` contributions, by module.
import type { ComponentType } from 'react'
import type { DialogProps } from '@tessera/types'
import { PROMPT_DIALOG_MODULE } from '../../../shared/dialogs/types'
import { PROBLEMS_DIALOG_MODULE } from '../../../shared/problems/types'
import { LOGS_DIALOG_MODULE } from '../../../shared/logging/types'
import { LICENSES_DIALOG_MODULE } from '../../../shared/licenses/list'
import { LicensesDialog } from './LicensesDialog'
import { LogsDialog } from './LogsDialog'
import { ProblemsDialog } from './ProblemsDialog'
import { PromptDialog } from './PromptDialog'

export type DialogComponent = ComponentType<DialogProps<any, any>>

export const BUILT_IN_DIALOGS: Readonly<Record<string, DialogComponent>> = {
  [PROMPT_DIALOG_MODULE]: PromptDialog,
  [PROBLEMS_DIALOG_MODULE]: ProblemsDialog,
  [LOGS_DIALOG_MODULE]: LogsDialog,
  [LICENSES_DIALOG_MODULE]: LicensesDialog
}
