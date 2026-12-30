'use client';

import Link from 'next/link';
import {
  ArrowRight,
  Bell,
  BellRing,
  CalendarClock,
  FileText,
  History,
  LayoutGrid,
  Pill,
  Settings,
  Shield,
  ShieldCheck,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { roleHomePath, useApp } from '@/lib/app-context';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Disclaimer } from '@/components/ui/disclaimer';

export default function HomePage() {
  const { user, authReady, lang } = useApp();
  const bn = lang === 'bn';

  const features = [
    {
      Icon: BellRing,
      title: bn ? 'সময়মতো ওষুধের অ্যালার্ম' : 'Timely Medicine Alarms',
      desc: bn
        ? 'সকাল, দুপুর, রাত ও প্রয়োজনভিত্তিক (PRN) ওষুধের সহজ রিমাইন্ডার এবং ২০-মিনিট ডাবল-ট্যাপ সুরক্ষা।'
        : 'Simple morning, noon, night, and PRN reminders with a 20-minute double-tap safety guard.',
    },
    {
      Icon: ShieldCheck,
      title: bn ? 'ইন্টারঅ্যাকশন ও অ্যালার্জি সতর্কতা' : 'Interaction & Allergy Safety',
      desc: bn
        ? 'একাধিক ওষুধের ক্ষতিকর বিক্রিয়া, ডুপ্লিকেট জেনেরিক এবং অ্যালার্জির ঝুঁকি আগেই জানিয়ে দেয়।'
        : 'Flags potential drug interactions, duplicate generics, and allergy risks automatically.',
    },
    {
      Icon: Wallet,
      title: bn ? 'সাশ্রয়ী বাংলাদেশি বিকল্প' : 'Affordable Local Alternatives',
      desc: bn
        ? 'একই জেনেরিক, মাত্রা ও ফর্মের সাশ্রয়ী বিকল্প খুঁজে মাসিক আনুমানিক সাশ্রয় দেখায়।'
        : 'Compares identical compositions and release types to estimate monthly savings.',
    },
    {
      Icon: Users,
      title: bn ? 'পরিবার ও কেয়ারগিভার সার্কেল' : 'Family & Caregiver Circle',
      desc: bn
        ? 'দূরে থেকেও প্রিয়জনের ওষুধ খাওয়ার অবস্থা ও জরুরি মিসড-ডোজ অ্যালার্ট সহজে দেখুন।'
        : 'Monitor loved ones remotely with missed-dose escalations and dual timezones.',
    },
  ];

  const rolesGuide = [
    {
      Icon: CalendarClock,
      title: bn ? 'রোগী (Patient)' : 'Patient',
      desc: bn
        ? 'আজকের ওষুধ (সকাল/দুপুর/রাত), প্রেসক্রিপশন, BP/সুগার হিস্ট্রি, জরুরি কার্ড ও A4 ডাক্তার ভিজিট কার্ড।'
        : 'Today’s doses (morning/noon/night), prescriptions, vitals history, emergency card, and A4 doctor visit card.',
    },
    {
      Icon: UserCheck,
      title: bn ? 'কেয়ারগিভার (Caregiver)' : 'Caregiver',
      desc: bn
        ? 'পরিবারের রোগী যুক্ত/তৈরি করা, ডোজ ও Vitals দেখা, সাশ্রয় ও ৭ দিনের রিফিল তালিকা এবং মিসড-ডোজ অ্যালার্ট।'
        : 'Link or create patient accounts, log doses & vitals, savings & 7-day refill list, and missed-dose alerts.',
    },
    {
      Icon: Shield,
      title: bn ? 'অ্যাডমিন (Admin Ops)' : 'Admin Ops',
      desc: bn
        ? 'প্রাইভেসি-সেফ KPI, জেনেরিক/ব্র্যান্ড ক্যাটালগ, ইন্টারঅ্যাকশন সিমুলেটর, জব কিউ ও অডিট লগ (স্বাস্থ্যতথ্য লুকানো)।'
        : 'Privacy-safe KPIs, catalog manager, interaction simulator, job queue, and audit logs (no health data).',
    },
  ];

  const steps = [
    {
      num: '১',
      numEn: '1',
      title: bn ? 'অ্যাকাউন্ট খুলুন বা লগইন করুন' : 'Sign up or log in',
      desc: bn
        ? 'রোগী বা কেয়ারগিভার হিসেবে মোবাইল নম্বর দিয়ে নিবন্ধন করুন।'
        : 'Register as a patient or caregiver using your mobile number.',
    },
    {
      num: '২',
      numEn: '2',
      title: bn ? 'প্রেসক্রিপশন ও ওষুধ যোগ করুন' : 'Add prescription & schedule',
      desc: bn
        ? 'ওষুধের নাম, মাত্রা, সময় ও স্টক লিখুন—আজকের ডোজ সাথে সাথে তৈরি হবে।'
        : 'Enter medicine, dosage, time slots, and stock—today’s doses generate instantly.',
    },
    {
      num: '৩',
      numEn: '3',
      title: bn ? 'পরিবারকে যুক্ত করুন' : 'Connect your family',
      desc: bn
        ? '৬ সংখ্যার ইনভাইট কোড শেয়ার করুন অথবা কেয়ারগিভার সরাসরি রোগী তৈরি করুন।'
        : 'Share a 6-digit invite code or let a caregiver create a patient profile directly.',
    },
  ];

  const quickLinks =
    user?.role === 'ADMIN'
      ? [
          { href: '/admin', label: bn ? 'অ্যাডমিন ওভারভিউ' : 'Admin Overview', Icon: Shield },
          { href: '/admin/catalog', label: bn ? 'ক্যাটালগ ম্যানেজার' : 'Catalog Manager', Icon: LayoutGrid },
          { href: '/notifications', label: bn ? 'অ্যালার্ট সেন্টার' : 'Alert Center', Icon: Bell },
          { href: '/settings', label: bn ? 'সেটিংস' : 'Settings', Icon: Settings },
        ]
      : user?.role === 'CAREGIVER'
        ? [
            { href: '/caregiver/dashboard', label: bn ? 'কেয়ারগিভার ড্যাশবোর্ড' : 'Caregiver Dashboard', Icon: UserCheck },
            { href: '/notifications', label: bn ? 'অ্যালার্ট সেন্টার' : 'Alert Center', Icon: Bell },
            { href: '/medicines', label: bn ? 'ওষুধ ও সাশ্রয়' : 'Medicines & Savings', Icon: Pill },
            { href: '/settings', label: bn ? 'সেটিংস ও কেয়ার সার্কেল' : 'Settings & Care Circle', Icon: Settings },
          ]
        : [
            { href: '/patient/today', label: bn ? 'আজকের ওষুধ' : "Today's Medicines", Icon: CalendarClock },
            { href: '/patient/prescriptions', label: bn ? 'প্রেসক্রিপশন ও শিডিউল' : 'Prescriptions & Schedules', Icon: FileText },
            { href: '/patient/history', label: bn ? 'হিস্ট্রি ও Vitals' : 'History & Vitals', Icon: History },
            { href: '/patient/summary-card', label: bn ? 'ডাক্তার ভিজিট কার্ড' : 'Doctor Visit Card', Icon: FileText },
          ];

  return (
    <div className="space-y-6">
      <Card className="space-y-5 p-6 sm:p-8">
        <div className="max-w-3xl space-y-3">
          <p className="inline-flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--navbar)] px-3 py-1 text-sm font-semibold text-[var(--primary)]">
            {bn ? 'CareHub — বাংলাদেশের পরিবারের জন্য' : 'CareHub — Built for Bangladeshi Families'}
          </p>
          {authReady && user ? (
            <>
              <h1 className="text-2xl font-bold leading-snug text-[var(--ink)] sm:text-3xl">
                {bn ? `স্বাগতম, ${user.name}` : `Welcome back, ${user.name}`}
              </h1>
              <p className="text-base leading-relaxed text-[var(--muted)]">
                {bn
                  ? 'নিচের বাটন থেকে সরাসরি আপনার ড্যাশবোর্ড ও প্রতিদিনের কাজে চলে যান।'
                  : 'Jump directly into your dashboard and daily care tools below.'}
              </p>
            </>
          ) : (
            <>
              <h1 className="text-2xl font-bold leading-snug text-[var(--ink)] sm:text-3xl">
                {bn
                  ? 'পরিবারের ওষুধের সময়, নিরাপত্তা ও সাশ্রয়—সব এক জায়গায়'
                  : 'Family medicine schedules, safety checks, and savings in one place'}
              </h1>
              <p className="text-base leading-relaxed text-[var(--muted)]">
                {bn
                  ? 'বয়স্ক বাবা-মায়ের ওষুধ মনে রাখা, ভুল ডোজ বা ইন্টারঅ্যাকশন এড়ানো এবং নিরাপদ সাশ্রয়ী বিকল্প জানতে CareHub ব্যবহার করুন।'
                  : 'Help loved ones stay on schedule, avoid dangerous drug interactions, and find affordable same-composition alternatives.'}
              </p>
            </>
          )}
        </div>

        <div className="flex flex-wrap gap-3">
          {authReady && user ? (
            <>
              <Link href={user.mustChangePassword ? '/settings' : roleHomePath(user.role)}>
                <Button variant="accent">
                  <span>{bn ? 'আমার ড্যাশবোর্ডে যান' : 'Go to my dashboard'}</span>
                  <ArrowRight className="h-5 w-5" />
                </Button>
              </Link>
              <Link href="/medicines">
                <Button variant="secondary">
                  <Pill className="h-5 w-5" />
                  <span>{bn ? 'ওষুধ ও সাশ্রয় দেখুন' : 'Explore Medicines'}</span>
                </Button>
              </Link>
            </>
          ) : (
            <>
              <Link href="/register">
                <Button variant="accent">
                  {bn ? 'নতুন অ্যাকাউন্ট খুলুন' : 'Create Free Account'}
                </Button>
              </Link>
              <Link href="/login">
                <Button variant="secondary">{bn ? 'লগইন করুন' : 'Login'}</Button>
              </Link>
            </>
          )}
        </div>

        <Disclaimer variant="card" />
      </Card>

      {authReady && user && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-[var(--ink)]">
            {bn ? 'দ্রুত শর্টকাট' : 'Quick Actions'}
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {quickLinks.map(({ href, label, Icon }) => (
              <Link key={href} href={href}>
                <Card className="flex h-full items-center gap-3 transition hover:border-[var(--primary)]">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--navbar)] text-[var(--primary)]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="text-base font-bold text-[var(--ink)]">{label}</span>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--ink)]">
          {bn ? 'মূল বৈশিষ্ট্যসমূহ' : 'Core Features'}
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {features.map(({ Icon, title, desc }) => (
            <Card key={title} className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--navbar)] text-[var(--primary)]">
                <Icon className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-[var(--ink)]">{title}</h3>
                <p className="text-base text-[var(--muted)]">{desc}</p>
              </div>
            </Card>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--ink)]">
          {bn ? 'লগইনের পর কোন ভূমিকায় কী পাবেন' : 'What Each Role Gets After Login'}
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {rolesGuide.map(({ Icon, title, desc }) => (
            <Card key={title} className="space-y-2">
              <div className="flex items-center gap-2 text-[var(--primary)]">
                <Icon className="h-5 w-5 shrink-0" />
                <h3 className="text-lg font-bold text-[var(--ink)]">{title}</h3>
              </div>
              <p className="text-sm leading-relaxed text-[var(--muted)]">{desc}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--ink)]">
          {bn ? 'কীভাবে শুরু করবেন (৩ সহজ ধাপ)' : 'How to Get Started (3 Simple Steps)'}
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {steps.map((s) => (
            <Card key={s.numEn} className="space-y-2">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--primary)] bg-[var(--navbar)] text-base font-bold text-[var(--primary)]">
                {bn ? s.num : s.numEn}
              </span>
              <h3 className="text-base font-bold text-[var(--ink)]">{s.title}</h3>
              <p className="text-sm text-[var(--muted)]">{s.desc}</p>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
