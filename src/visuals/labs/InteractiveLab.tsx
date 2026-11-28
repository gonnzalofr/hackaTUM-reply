/** Dispatcher mapping each manifest asset (and optional agent initial params) to its interactive lab. */
import type {
  AnyLabParams,
  DerivativeLabParams,
  EigenProjLabParams,
  FunctionMachineLabParams,
  LimitsLabParams,
  Matrix2DLabParams,
  Planes3DLabParams,
  RiemannLabParams,
  SecantIntervalLabParams,
  Surface3DLabParams,
  UnitCircleLabParams,
} from '../labParams'
import type { InteractiveLabId } from '../types'
import { DerivativeLab } from './DerivativeLab'
import { EigenProjLab } from './EigenProjLab'
import { FunctionMachineLab } from './FunctionMachineLab'
import { LimitsLab } from './LimitsLab'
import { Matrix2DLab } from './Matrix2DLab'
import { Planes3DLab } from './Planes3DLab'
import { RiemannLab } from './RiemannLab'
import { SecantIntervalLab } from './SecantIntervalLab'
import { Surface3DLab } from './Surface3DLab'
import { UnitCircleLab } from './UnitCircleLab'

export function InteractiveLab({
  labId,
  initialParams,
}: {
  labId: InteractiveLabId
  initialParams?: AnyLabParams
}) {
  switch (labId) {
    case 'function-machine':
      return <FunctionMachineLab initialParams={initialParams as FunctionMachineLabParams | undefined} />
    case 'secant-interval':
      return <SecantIntervalLab initialParams={initialParams as SecantIntervalLabParams | undefined} />
    case 'limits-approach':
      return <LimitsLab initialParams={initialParams as LimitsLabParams | undefined} />
    case 'unit-circle':
      return <UnitCircleLab initialParams={initialParams as UnitCircleLabParams | undefined} />
    case 'derivative':
      return <DerivativeLab initialParams={initialParams as DerivativeLabParams | undefined} />
    case 'riemann':
      return <RiemannLab initialParams={initialParams as RiemannLabParams | undefined} />
    case 'surface-3d':
      return <Surface3DLab initialParams={initialParams as Surface3DLabParams | undefined} />
    case 'planes-3d':
      return <Planes3DLab initialParams={initialParams as Planes3DLabParams | undefined} />
    case 'matrix-2d':
      return <Matrix2DLab initialParams={initialParams as Matrix2DLabParams | undefined} />
    case 'eigen-proj':
      return <EigenProjLab initialParams={initialParams as EigenProjLabParams | undefined} />
  }
}
