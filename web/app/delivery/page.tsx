import { Suspense } from 'react';
import { DeliveryView } from '../../components/views/DeliveryView';

export default function Page() {
  return <Suspense fallback={null}><DeliveryView /></Suspense>;
}
