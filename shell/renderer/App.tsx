import { Typography } from '@tessera/ui'
import { LayoutController } from './layout/LayoutController'
import { MenuBar } from './menus/MenuBar'

export default function App() {
  return <LayoutController welcome={<Welcome />} menuBar={<MenuBar />} />
}

/** Shown when no plugin contributes to the main slot. */
function Welcome() {
  return (
    <>
      <Typography variant="title" component="h1" gutterBottom>
        Tessera
      </Typography>
      <Typography>Renderer shell is running.</Typography>
    </>
  )
}
