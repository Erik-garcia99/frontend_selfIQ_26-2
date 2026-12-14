import { useDevices } from '../context/DeviceContext';
import BranchSelector from './BranchSelector';

// Adaptador del personal. Conserva su contexto, consultas y selección de tienda.
export default function BranchSwitcher({ appearance } = {}) {
  const { branchId, branches, selectBranch, loadingBranches, branchError, reloadBranches } = useDevices();
  return <BranchSelector appearance={appearance} branchId={branchId} branches={branches}
    selectBranch={selectBranch} loadingBranches={loadingBranches}
    branchError={branchError} reloadBranches={reloadBranches} />;
}
