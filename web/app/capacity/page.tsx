import { Suspense } from 'react';
import { CapacityView } from '../../components/views/CapacityView';

export default function Page() {
  return <Suspense fallback={null}><CapacityView /></Suspense>;
}
