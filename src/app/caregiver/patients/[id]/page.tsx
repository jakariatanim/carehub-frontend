import { CaregiverPatientDetail } from '@/components/caregiver/patient-detail';

export default async function CaregiverPatientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <CaregiverPatientDetail patientId={id} />;
}
