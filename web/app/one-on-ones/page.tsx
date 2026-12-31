import { Suspense } from 'react';
import { OneOnOnesView } from '../../components/views/OneOnOnesView';

export default function Page() {
  return <Suspense fallback={null}><OneOnOnesView /></Suspense>;
}
