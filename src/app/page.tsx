'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BadgePercent,
  Bell,
  BellRing,
  CalendarClock,
  CheckCircle2,
  EyeOff,
  FileText,
  Globe,
  HeartHandshake,
  HeartPulse,
  History,
  LayoutGrid,
  Lock,
  Pill,
  Printer,
  RefreshCw,
  Settings,
  Shield,
  ShieldCheck,
  UserCheck,
  Users,
  Volume2,
} from 'lucide-react';
import { roleHomePath, useApp } from '@/lib/app-context';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Disclaimer } from '@/components/ui/disclaimer';
import { ScrollReveal } from '@/components/ui/scroll-reveal';

type RoleTabId = 'PATIENT' | 'CAREGIVER' | 'ADMIN';

export default function HomePage() {
  const { user, authReady, lang } = useApp();
  const bn = lang === 'bn';
  const [activeRoleTab, setActiveRoleTab] = useState<RoleTabId>('PATIENT');

  const trustPillars = [
    {
      Icon: HeartHandshake,
      label: bn ? 'কেয়ারগিভার সাপোর্ট' : 'Caregiver Support',
      subLine1: bn ? 'দূর থেকেও বাবা-মায়ের প্রতিদিনের' : 'Monitor parents’ daily medicines',
      subLine2: bn ? 'ওষুধ ও রুটিনে সহজ নজরদারি' : 'and care routines from afar',
      href: '/#roles',
      cardStyle: {
        backgroundColor: 'color-mix(in srgb, var(--primary) 8%, white)',
        borderColor: 'color-mix(in srgb, var(--primary) 24%, white)',
      },
      iconClass: 'bg-[var(--primary)] text-white shadow-sm',
    },
    {
      Icon: BellRing,
      label: bn ? 'সঠিক সময়ে অ্যালার্ট' : 'Timely Alerts',
      subLine1: bn ? 'ডোজ মিস হলে কিংবা ওষুধ ফুরালে' : 'Instant alerts when a dose is',
      subLine2: bn ? 'সাথে সাথেই তাৎক্ষণিক সতর্কতা' : 'missed or stock runs low',
      href: '/#features',
      cardStyle: {
        backgroundColor: 'color-mix(in srgb, var(--accent) 8%, white)',
        borderColor: 'color-mix(in srgb, var(--accent) 24%, white)',
      },
      iconClass: 'bg-[var(--accent)] text-white shadow-sm',
    },
    {
      Icon: BadgePercent,
      label: bn ? 'সাশ্রয়ী ওষুধের বিকল্প' : 'Affordable Alternatives',
      subLine1: bn ? 'একই জেনেরিকের কম দামের নির্ভরযোগ্য' : 'Compare lower-cost brands with',
      subLine2: bn ? 'ব্র্যান্ডগুলোর সহজ মূল্য তুলনা' : 'the exact same generic formula',
      href: '/medicines',
      cardStyle: {
        backgroundColor: 'color-mix(in srgb, var(--warn) 8%, white)',
        borderColor: 'color-mix(in srgb, var(--warn) 24%, white)',
      },
      iconClass: 'bg-[var(--warn)] text-white shadow-sm',
    },
    {
      Icon: ShieldCheck,
      label: bn ? 'বিজ্ঞাপনমুক্ত ও শতভাগ ফ্রি' : 'Ad-Free & 100% Free',
      subLine1: bn ? 'কোনো বিজ্ঞাপন বা ট্র্যাকার নেই,' : 'Zero ads or third-party trackers,',
      subLine2: bn ? 'আপনার স্বাস্থ্যতথ্য থাকে সুরক্ষিত' : 'your health data stays private',
      href: '/#privacy',
      cardStyle: {
        backgroundColor: 'color-mix(in srgb, var(--tint-rose-border) 8%, white)',
        borderColor: 'color-mix(in srgb, var(--tint-rose-border) 24%, white)',
      },
      iconClass: 'bg-[var(--tint-rose-border)] text-white shadow-sm',
    },
  ];

  const roleTabs: {
    id: RoleTabId;
    label: string;
    Icon: typeof Users;
    headline: string;
    desc: string;
    highlights: string[];
    badge: string;
    accentColor: string;
  }[] = [
    {
      id: 'PATIENT',
      label: bn ? 'রোগী (Patient)' : 'Patient',
      Icon: CalendarClock,
      badge: bn ? 'দৈনন্দিন ব্যবহারের জন্য' : 'For daily use',
      accentColor: 'text-[var(--accent)]',
      headline: bn
        ? 'সহজ, বড় লেখা ও ভয়মুক্ত ওষুধের তালিকা'
        : 'Simple, large-text daily medicine tracker',
      desc: bn
        ? 'বয়স্ক বাবা-মায়েরাও যেন সহজে পড়তে ও চাপতে পারেন—সকাল, দুপুর, বিকেল-সন্ধ্যা, রাত ও PRN অনুযায়ী সাজানো আজকের ডোজ, প্রেসক্রিপশন, BP/সুগার হিস্ট্রি ও A4 ডাক্তার ভিজিট কার্ড।'
        : 'Designed for effortless reading—morning, noon, evening, night & PRN doses, prescriptions, BP/sugar history, emergency card, and printable A4 visit card.',
      highlights: bn
        ? [
            '৪ বেলা + PRN ভাগ করা আজকের ডোজ',
            '২০-মিনিট ডাবল-ট্যাপ সুরক্ষা',
            'অফলাইন ব্রাউজার অ্যালার্ম টোন',
            'এক ক্লিকে প্রিন্টযোগ্য A4 ভিজিট কার্ড',
          ]
        : [
            '4 daily time slots + PRN grouping',
            '20-minute double-tap safety guard',
            'Offline browser alarm tones',
            'One-click printable A4 visit card',
          ],
    },
    {
      id: 'CAREGIVER',
      label: bn ? 'কেয়ারগিভার (Caregiver)' : 'Caregiver',
      Icon: UserCheck,
      badge: bn ? 'পরিবারের সদস্যদের জন্য' : 'For family members',
      accentColor: 'text-[var(--primary)]',
      headline: bn
        ? 'দূর থেকেও বাবা-মায়ের ওষুধ ও রিফিলের পূর্ণ নজরদারি'
        : 'Monitor parents’ doses and refills from anywhere',
      desc: bn
        ? '৬-সংখ্যার নিরাপদ ইনভাইট কোডে রোগী যুক্ত করুন অথবা নিজেই প্রোফাইল তৈরি করুন। ডোজ মিস হলে L1/L2 সতর্কবার্তা পান এবং ৭ দিনের রিফিল ও সাশ্রয়ের হিসাব এক নজরে দেখুন।'
        : 'Link via a 6-digit invite code or create a patient profile directly. Receive L1/L2 missed-dose escalations and track 7-day refills and savings at a glance.',
      highlights: bn
        ? [
            'ইনভাইট কোড বা সরাসরি রোগী প্রোফাইল তৈরি',
            'মিসড-ডোজ অ্যালার্ট (L1/L2 এসক্যালেশন)',
            'দ্বিগুণ টাইমজোন (Asia/Dhaka ও আপনার সময়)',
            '৭ দিনের লো-স্টক রিফিল ও সাশ্রয়ের তালিকা',
          ]
        : [
            '6-digit invite or assisted patient creation',
            'L1/L2 missed-dose alert escalations',
            'Dual timezone (Asia/Dhaka & local time)',
            '7-day low-stock refill & savings list',
          ],
    },
    {
      id: 'ADMIN',
      label: bn ? 'অ্যাডমিন (Admin Ops)' : 'Admin Ops',
      Icon: Shield,
      badge: bn ? 'সিস্টেম পরিচালনা' : 'Operations only',
      accentColor: 'text-[var(--secondary)]',
      headline: bn
        ? 'স্বাস্থ্যতথ্য সম্পূর্ণ আড়ালে রেখে নিরাপদ সিস্টেম পরিচালনা'
        : 'Privacy-safe catalog and system operations',
      desc: bn
        ? 'জেনেরিক ও ব্র্যান্ড ক্যাটালগ, ইন্টারঅ্যাকশন সিমুলেটর, জব কিউ ও অডিট লগ পরিচালনা করুন—কিন্তু কোনো রোগীর প্রেসক্রিপশন বা ব্যক্তিগত স্বাস্থ্যতথ্য অ্যাডমিন কখনোই দেখতে পান না।'
        : 'Manage generic/brand catalogs, interaction rules, job queues, and audit logs—while patient health data remains strictly isolated and invisible to admins.',
      highlights: bn
        ? [
            'প্রাইভেসি-সেফ KPI ও ডেটা কোয়ালিটি ড্যাশবোর্ড',
            'জেনেরিক, ব্র্যান্ড ও ইন্টারঅ্যাকশন রুল ম্যানেজার',
            'ইন্টারঅ্যাকশন সিমুলেটর ও জব কিউ মনিটরিং',
            'রোগীর স্বাস্থ্যতথ্য অ্যাডমিনের কাছে বন্ধ (403)',
          ]
        : [
            'Privacy-safe KPI & data quality overview',
            'Generic, brand & interaction rule manager',
            'Interaction simulator & job queue monitoring',
            'Patient health data blocked for admins (403)',
          ],
    },
  ];

  const activeRole = roleTabs.find((r) => r.id === activeRoleTab) ?? roleTabs[0];
  const ActiveRoleIcon = activeRole.Icon;

  const steps = [
    {
      num: bn ? '০১' : '01',
      title: bn ? 'অ্যাকাউন্ট খুলুন' : 'Create your account',
      desc: bn
        ? 'মোবাইল নম্বর দিয়ে রোগী অথবা কেয়ারগিভার হিসেবে ১ মিনিটে নিবন্ধন করুন।'
        : 'Sign up in a minute as a patient or caregiver using your mobile number.',
    },
    {
      num: bn ? '০২' : '02',
      title: bn ? 'ওষুধ ও সময়সূচি যোগ করুন' : 'Add medicines & slots',
      desc: bn
        ? 'ওষুধের নাম, মাত্রা, সময় ও স্টক লিখুন—আজকের ডোজ সাথে সাথে তৈরি হবে।'
        : 'Enter name, dosage, time slots, and stock—today’s doses generate immediately.',
    },
    {
      num: bn ? '০৩' : '03',
      title: bn ? 'পরিবারকে যুক্ত করুন' : 'Connect your family',
      desc: bn
        ? '৬-সংখ্যার ইনভাইট কোড শেয়ার করুন অথবা সরাসরি রোগীর প্রোফাইল তৈরি করুন।'
        : 'Share a 6-digit invite code or create a patient profile directly.',
    },
  ];

  const privacyPoints = [
    {
      Icon: EyeOff,
      title: bn ? 'অ্যাডমিন স্বাস্থ্যতথ্য দেখেন না' : 'Admins never see health data',
      desc: bn
        ? 'প্রেসক্রিপশন, ওষুধ, অ্যালার্জি ও Vitals শুধু রোগী ও অনুমোদিত কেয়ারগিভারের জন্য।'
        : 'Prescriptions, medicines, allergies, and vitals are strictly isolated from admins.',
      cardClass: 'bg-[var(--tint-indigo)] border-[var(--tint-indigo-border)] border-l-[var(--primary)]',
      iconClass: 'bg-[var(--primary)] text-white',
    },
    {
      Icon: Users,
      title: bn ? 'যেকোনো সময় লিংক বাতিল (Revoke)' : 'Revoke caregiver access anytime',
      desc: bn
        ? 'রোগী বা প্রাইমারি কেয়ারগিভার যেকোনো মুহূর্তে সেটিংস থেকে সংযোগ বন্ধ করতে পারবেন।'
        : 'Disconnect a linked caregiver immediately from Settings whenever needed.',
      cardClass: 'bg-[var(--tint-teal)] border-[var(--tint-teal-border)] border-l-[var(--tint-teal-border)]',
      iconClass: 'bg-[var(--tint-teal-border)] text-white',
    },
    {
      Icon: Lock,
      title: bn ? 'পাসওয়ার্ড/PIN রিসেটে লগ ও সতর্কতা' : 'Audit logs on PIN/password reset',
      desc: bn
        ? 'নিরাপত্তা পরিবর্তন হলে অডিট লগ তৈরি হয় ও অস্থায়ী পাসওয়ার্ড বদলানো বাধ্যতামূলক থাকে।'
        : 'Every reset is logged and forces a fresh password change before access continues.',
      cardClass: 'bg-[var(--tint-amber)] border-[var(--tint-amber-border)] border-l-[var(--warn)]',
      iconClass: 'bg-[var(--warn)] text-white',
    },
    {
      Icon: ShieldCheck,
      title: bn ? 'কোনো বিজ্ঞাপন বা ডেটা বিক্রি নেই' : 'No ads or data selling',
      desc: bn
        ? 'কোনো তৃতীয় পক্ষের ট্র্যাকার, পপআপ বিজ্ঞাপন বা ফার্মাসিউটিক্যাল প্রচারণা নেই।'
        : 'Zero third-party trackers, popup ads, or commercial pharma promotions.',
      cardClass: 'bg-[var(--tint-emerald)] border-[var(--tint-emerald-border)] border-l-[var(--accent)]',
      iconClass: 'bg-[var(--accent)] text-white',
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

  /* ---------------- Logged-in Quick Dashboard Landing ---------------- */
  if (authReady && user) {
    return (
      <div className="space-y-6">
        <Card className="ch-hero-in space-y-5 p-6 sm:p-8">
          <div className="max-w-3xl space-y-3">
            <p className="inline-flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--navbar)] px-3 py-1 text-sm font-semibold text-[var(--primary)]">
              {bn ? 'CareHub — বাংলাদেশের পরিবারের জন্য' : 'CareHub — Built for Bangladeshi Families'}
            </p>
            <h1 className="text-2xl font-bold leading-snug text-[var(--ink)] sm:text-3xl">
              {bn ? `স্বাগতম, ${user.name}` : `Welcome back, ${user.name}`}
            </h1>
            <p className="text-base leading-relaxed text-[var(--muted)]">
              {bn
                ? 'নিচের বাটন থেকে সরাসরি আপনার ড্যাশবোর্ড ও প্রতিদিনের কাজে চলে যান।'
                : 'Jump directly into your dashboard and daily care tools below.'}
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link href={user.mustChangePassword ? '/settings' : roleHomePath(user.role)}>
              <Button variant="accent" className="group">
                <span>{bn ? 'আমার ড্যাশবোর্ডে যান' : 'Go to my dashboard'}</span>
                <ArrowRight className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1" />
              </Button>
            </Link>
            <Link href="/medicines">
              <Button variant="secondary">
                <Pill className="h-5 w-5" />
                <span>{bn ? 'ওষুধ ও সাশ্রয় দেখুন' : 'Explore Medicines'}</span>
              </Button>
            </Link>
          </div>

          <Disclaimer variant="card" />
        </Card>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-[var(--ink)]">
            {bn ? 'দ্রুত শর্টকাট' : 'Quick Actions'}
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {quickLinks.map(({ href, label, Icon }) => (
              <Link key={href} href={href} className="group block">
                <Card className="flex h-full items-center gap-3 transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-[var(--primary)]">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--navbar)] text-[var(--primary)] transition-colors duration-200 group-hover:border-[var(--primary)] group-hover:bg-[var(--primary)] group-hover:text-white">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="text-base font-bold text-[var(--ink)] transition-colors group-hover:text-[var(--primary)]">
                    {label}
                  </span>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      </div>
    );
  }

  /* ---------------- Public Logged-out Healthcare Landing Page ---------------- */
  return (
    <div className="w-full overflow-x-clip">
      {/* SECTION 1: Editorial Classical Arch Hero with Light Shifting Dual-Color Motion */}
      <section className="ch-hero-surface relative overflow-hidden pt-12 pb-24 sm:pt-16 sm:pb-32 lg:pt-20 lg:pb-36">
        {/* Crisp subtle architectural grid fading softly at edges */}
        <div aria-hidden="true" className="ch-hero-grid pointer-events-none absolute inset-0" />

        {/* Calm luminous drifting color washes (zero floating dots) */}
        <div
          aria-hidden="true"
          className="ch-aurora-a pointer-events-none absolute -top-24 -right-16 h-[460px] w-[460px] rounded-full blur-3xl"
          style={{ background: 'color-mix(in srgb, var(--accent) 26%, transparent)' }}
        />
        <div
          aria-hidden="true"
          className="ch-aurora-b pointer-events-none absolute -bottom-24 -left-16 h-[420px] w-[420px] rounded-full blur-3xl"
          style={{ background: 'color-mix(in srgb, var(--secondary) 22%, transparent)' }}
        />

        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-14">
            {/* Left Copy — Clean editorial typography pairing (Li Ador Noirrit + Bornomala) */}
            <div className="space-y-7 lg:col-span-6">
              <h1 className="ch-hero-in ch-font-display text-3xl font-bold leading-[1.3] tracking-tight text-[var(--ink)] sm:text-5xl lg:text-[3.05rem]">
                {bn ? (
                  <>
                    আপনি দূরে থাকলেও,{' '}
                    <span className="whitespace-nowrap text-[var(--accent)]">বাবা-মায়ের</span> কোনো
                    ওষুধ যেন আর মিস না হয়
                  </>
                ) : (
                  <>
                    Even from afar,{' '}
                    <span className="whitespace-nowrap text-[var(--accent)]">your parents’</span>{' '}
                    medicines are never missed
                  </>
                )}
              </h1>

              <p className="ch-hero-in-delay-1 max-w-xl text-base font-medium leading-relaxed text-[var(--ink)] sm:text-lg">
                {bn
                  ? 'সকাল থেকে রাতের ডোজ মনে রাখা, ইন্টারঅ্যাকশন সতর্কতা এবং একই জেনেরিকের সাশ্রয়ী বিকল্প—সবই সহজ বাংলায়।'
                  : 'Track daily doses from morning to night, spot interactions early, and compare affordable same-generic alternatives.'}
              </p>

              <div className="ch-hero-in-delay-2 flex flex-wrap items-center gap-5 pt-1">
                <Link href="/register" className="w-full sm:w-auto">
                  <Button
                    variant="accent"
                    className="group w-full rounded-full px-8 shadow-[0_14px_30px_-12px_rgba(4,108,78,0.55)] sm:w-auto"
                  >
                    <span>{bn ? 'বিনামূল্যে শুরু করুন' : 'Get Started Free'}</span>
                    <ArrowRight className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1" />
                  </Button>
                </Link>
                <Link
                  href="/#how-it-works"
                  className="group inline-flex min-h-[48px] items-center justify-center gap-1.5 px-2 text-base font-bold text-[var(--primary)] transition-colors hover:text-[var(--accent)]"
                >
                  <span>{bn ? 'কীভাবে কাজ করে' : 'How it works'}</span>
                  <ArrowRight className="h-4 w-4 rotate-90 transition-transform duration-200 group-hover:translate-y-0.5" />
                </Link>
              </div>
            </div>

            {/* Right Classical Arch Photo Frame with Orbital Ring & Interactive Hover Sheen */}
            <div className="ch-hero-visual group/arch relative mx-auto w-full max-w-[440px] lg:col-span-6 lg:max-w-[470px]">
              {/* Slowly rotating delicate dashed ring behind arch */}
              <div
                aria-hidden="true"
                className="ch-orbit-slow pointer-events-none absolute -top-8 -right-8 -bottom-8 -left-8 hidden rounded-full border border-dashed border-[var(--primary)]/25 sm:block"
              />
              {/* Outer hairline Indigo arch ring — aligns gracefully on hover */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-4 -right-4 bottom-5 left-5 rounded-t-[16rem] rounded-b-[2rem] border-[1.5px] border-[var(--primary)]/45 transition-all duration-700 ease-out group-hover/arch:-top-2.5 group-hover/arch:-right-2.5 group-hover/arch:bottom-3 group-hover/arch:left-3 group-hover/arch:border-[var(--primary)]/75"
              />
              {/* Soft Emerald frosted backing arch */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-4 right-5 -bottom-4 -left-4 rounded-t-[16rem] rounded-b-[2rem] border border-[var(--tint-emerald-border)]/50 bg-[var(--tint-emerald)]/70 backdrop-blur-sm transition-all duration-700 ease-out group-hover/arch:top-2.5 group-hover/arch:right-3 group-hover/arch:-bottom-2.5 group-hover/arch:-left-2.5"
              />
              {/* Primary framed photograph with crisp light mat border & hover sheen */}
              <div className="relative overflow-hidden rounded-t-[16rem] rounded-b-[2rem] border-[4px] border-white/95 bg-[var(--card)] shadow-[0_24px_55px_-22px_rgba(46,42,114,0.3)]">
                <img
                  src="/hero-care.jpg"
                  alt={
                    bn
                      ? 'একজন বাংলাদেশি ছেলে তার বাবার সাথে ট্যাবলেটে ওষুধের সময়সূচি দেখছেন'
                      : 'A Bangladeshi son calmly reviewing medicine schedule on a tablet with his father'
                  }
                  className="aspect-[4/4.35] w-full object-cover object-top transition-transform duration-700 ease-out group-hover/arch:scale-[1.038]"
                />
                {/* Soft bottom vignette for editorial depth */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/15 to-transparent"
                />
                {/* Diagonal glass sheen sweep on hover */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-1000 ease-out group-hover/arch:translate-x-full"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Clean single-edge curve — pure Hero background meeting the Trust Strip seamlessly */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 120"
          preserveAspectRatio="none"
          className="pointer-events-none absolute right-0 -bottom-px left-0 h-14 w-full sm:h-20 lg:h-24"
        >
          <path
            d="M0,44 C300,124 620,12 960,72 C1200,114 1340,48 1440,66 L1440,120 L0,120 Z"
            style={{ fill: 'var(--navbar)' }}
          />
        </svg>
      </section>

      {/* SECTION 2: Luminous Distinct Trust Pillar Cards */}
      <section
        aria-label={bn ? 'মূল ভিত্তি' : 'Core trust pillars'}
        className="border-b border-[var(--border)]/60 bg-[var(--navbar)] py-9 sm:py-11"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {trustPillars.map(({ Icon, label, subLine1, subLine2, href, cardStyle, iconClass }, i) => (
              <ScrollReveal key={label} delay={i * 70}>
                <Link
                  href={href}
                  style={cardStyle}
                  className="group relative flex h-full cursor-pointer flex-col items-center justify-start gap-3.5 rounded-2xl border p-6 text-center transition-all duration-300 ease-out hover:-translate-y-1.5 hover:shadow-[0_16px_32px_-16px_rgba(11,18,32,0.22)]"
                >
                  <ArrowUpRight
                    aria-hidden="true"
                    className="absolute top-3.5 right-3.5 h-4 w-4 translate-y-1 -translate-x-1 text-[var(--muted)] opacity-0 transition-all duration-300 group-hover:translate-x-0 group-hover:translate-y-0 group-hover:opacity-75"
                  />
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl transition-transform duration-300 ease-out group-hover:scale-110 group-hover:-rotate-3 ${iconClass}`}
                  >
                    <Icon className="h-5 w-5 stroke-[2]" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="ch-font-display text-[1.12rem] font-bold leading-snug text-[var(--ink)]">
                      {label}
                    </h3>
                    <p className="text-sm font-medium leading-relaxed text-[var(--muted)]">
                      <span className="block">{subLine1}</span>
                      <span className="block">{subLine2}</span>
                    </p>
                  </div>
                </Link>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 3: Upgraded Alternating Editorial Split with Distinct Band Colors */}
      <section id="features" className="scroll-mt-16 overflow-x-clip bg-white">
        {/* Centered Header: Large Display Heading + Calm Subtitle */}
        <div
          className="relative overflow-hidden border-b px-4 pt-12 pb-8 text-center sm:px-6 sm:pt-14 sm:pb-9"
          style={{
            backgroundColor: '#F4F6FA',
            borderColor: '#CBD5E1',
          }}
        >
          <div
            aria-hidden="true"
            className="ch-ambient-drift pointer-events-none absolute -top-20 left-1/4 h-56 w-56 rounded-full blur-3xl"
            style={{ background: 'color-mix(in srgb, var(--accent) 16%, transparent)' }}
          />
          <div
            aria-hidden="true"
            className="ch-ambient-drift pointer-events-none absolute -bottom-24 right-1/4 h-56 w-56 rounded-full blur-3xl"
            style={{
              background: 'color-mix(in srgb, var(--primary) 14%, transparent)',
              animationDelay: '-7s',
            }}
          />
          <ScrollReveal className="relative z-10 mx-auto max-w-3xl">
            <h2 className="ch-font-display text-3xl font-bold leading-tight tracking-tight text-[var(--ink)] sm:text-4xl lg:text-[2.75rem]">
              {bn ? 'মূল বৈশিষ্ট্যসমূহ' : 'Core Features'}
            </h2>
            <p className="mx-auto mt-2.5 max-w-xl text-base font-medium leading-relaxed text-[#334155] sm:text-lg">
              {bn
                ? 'পরিবারের প্রতিদিনের ওষুধ ব্যবস্থাপনা—এক জায়গায় পরিষ্কার ও নিরাপদ'
                : 'Clear, safe daily medication care—all in one place for your family'}
            </p>
          </ScrollReveal>
        </div>

        {/* Row 1: Alarms & Double-Tap Safety — Calm Lavender-Indigo Band */}
        <div
          className="relative overflow-hidden border-b py-8 sm:py-11"
          style={{
            backgroundColor: '#E8ECFA',
            borderColor: '#C7CEEE',
          }}
        >
          <div
            aria-hidden="true"
            className="ch-ambient-drift pointer-events-none absolute -top-16 -right-16 h-80 w-80 rounded-full blur-3xl"
            style={{ background: 'color-mix(in srgb, var(--primary) 16%, transparent)' }}
          />
          <div className="relative z-10 mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12">
            <ScrollReveal direction="left" className="space-y-4 lg:col-span-5">
              <div className="flex items-center gap-3">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--primary)] text-white shadow-[0_10px_22px_-10px_rgba(46,42,114,0.55)]">
                  <BellRing className="ch-bell-wiggle h-5 w-5" />
                </div>
                <span className="rounded-full border border-[var(--primary)]/35 bg-white px-3.5 py-1 text-xs font-bold tracking-wide text-[var(--primary)] shadow-xs">
                  {bn ? 'রিমাইন্ডার ও রুটিন' : 'REMINDERS'}
                </span>
              </div>
              <h3 className="ch-font-display text-2xl font-bold leading-snug text-[var(--ink)] sm:text-[1.95rem]">
                {bn
                  ? 'সময়মতো ওষুধের অ্যালার্ম ও ডাবল-ট্যাপ সুরক্ষা'
                  : 'Timely Alarms & Double-Tap Safety'}
              </h3>
              <p className="text-base leading-relaxed text-[#1E293B]">
                {bn
                  ? 'সঠিক সময়ে সহজ রিমাইন্ডার। ভুল করে ২০ মিনিটের মধ্যে দুইবার “খেয়েছি” চাপলে সাথে সাথে সতর্ক করে।'
                  : 'Simple on-time reminders. Warns immediately if “Taken” is tapped twice within 20 minutes.'}
              </p>
              <ul className="space-y-2.5 pt-1">
                {(bn
                  ? [
                      'প্রতিদিনের ডোজ ও প্রয়োজনভিত্তিক (PRN) তালিকা',
                      '২০ মিনিটের ডাবল-ট্যাপ সেফটি গার্ড',
                      'ইন্টারনেট ছাড়াও কাজ করা অফলাইন অ্যালার্ম টোন',
                    ]
                  : [
                      'Daily doses plus PRN grouping',
                      '20-minute double-tap safety guard',
                      'Offline-ready browser alarm tones',
                    ]
                ).map((item) => (
                  <li
                    key={item}
                    className="group/li flex items-start gap-2.5 text-sm font-semibold text-[var(--ink)] sm:text-[0.98rem]"
                  >
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--primary)] transition-transform duration-200 group-hover/li:scale-110" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </ScrollReveal>

            <ScrollReveal direction="right" delay={80} className="lg:col-span-7">
              <div className="group/media">
                <div className="relative overflow-hidden rounded-3xl bg-white shadow-[0_24px_50px_-24px_rgba(15,23,42,0.22)]">
                  <img
                    src="/images/alarm-reminder.jpg"
                    alt={
                      bn
                        ? 'সকালে বাবা টেবিলে বসে মোবাইলে ওষুধের রিমাইন্ডার ও পিল অর্গানাইজার দেখছেন'
                        : 'Elderly father checking his daily medicine reminder on his phone beside a pill organizer'
                    }
                    className="aspect-[16/10] w-full object-cover object-top transition-transform duration-700 ease-out group-hover/media:scale-[1.03]"
                  />
                  <div
                    aria-hidden="true"
                    className="ch-photo-sheen pointer-events-none absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/25 to-transparent"
                  />
                </div>
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex items-start gap-3.5 rounded-2xl bg-[#2E2A72] p-4 text-white shadow-[0_12px_24px_-14px_rgba(46,42,114,0.45)] transition-transform duration-300 hover:-translate-y-0.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
                      <Volume2 className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="ch-font-display text-base font-bold leading-snug text-white">
                        {bn ? 'অ্যালার্ম ও ভয়েস রিংটোন' : 'Alarm & Voice Tone'}
                      </p>
                      <p className="mt-0.5 text-xs font-medium leading-relaxed text-[#E2E8F0]">
                        {bn
                          ? 'ইন্টারনেট ছাড়াও ব্রাউজারে স্পষ্ট সতর্কতা'
                          : 'Clear browser alerts even offline'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3.5 rounded-2xl bg-[#0F4C5C] p-4 text-white shadow-[0_12px_24px_-14px_rgba(15,76,92,0.45)] transition-transform duration-300 hover:-translate-y-0.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
                      <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="ch-font-display text-base font-bold leading-snug text-white">
                        {bn ? 'ভুল ডোজ প্রতিরোধ' : 'Duplicate Dose Guard'}
                      </p>
                      <p className="mt-0.5 text-xs font-medium leading-relaxed text-[#E2E8F0]">
                        {bn
                          ? '২০ মিনিটের মধ্যে দ্বিতীয় ট্যাপে সতর্কবার্তা'
                          : 'Flags a second tap within 20 minutes'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </ScrollReveal>
          </div>
        </div>

        {/* Row 2: Interaction & Allergy Alerts — Fresh Sage-Emerald Band */}
        <div
          className="relative overflow-hidden border-b py-8 sm:py-11"
          style={{
            backgroundColor: '#DFF3EB',
            borderColor: '#A9DAC6',
          }}
        >
          <div
            aria-hidden="true"
            className="ch-ambient-drift pointer-events-none absolute -bottom-16 -left-16 h-80 w-80 rounded-full blur-3xl"
            style={{
              background: 'color-mix(in srgb, var(--accent) 16%, transparent)',
              animationDelay: '-5s',
            }}
          />
          <div className="relative z-10 mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12">
            <ScrollReveal direction="left" delay={80} className="lg:order-1 lg:col-span-7">
              <div className="group/media">
                <div className="relative overflow-hidden rounded-3xl bg-white shadow-[0_24px_50px_-24px_rgba(15,23,42,0.22)]">
                  <img
                    src="/images/safety-check.jpg"
                    alt={
                      bn
                        ? 'ছেলে তার বাবার পাশে বসে দুটি ওষুধের পাতা মনোযোগ দিয়ে মিলিয়ে দেখছেন'
                        : 'Adult son carefully comparing two medicine blister packs beside his father'
                    }
                    className="aspect-[16/10] w-full object-cover object-center transition-transform duration-700 ease-out group-hover/media:scale-[1.03]"
                  />
                  <div
                    aria-hidden="true"
                    className="ch-photo-sheen pointer-events-none absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/25 to-transparent"
                    style={{ animationDelay: '-3.5s' }}
                  />
                </div>
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex items-start gap-3.5 rounded-2xl bg-[#881337] p-4 text-white shadow-[0_12px_24px_-14px_rgba(136,19,55,0.45)] transition-transform duration-300 hover:-translate-y-0.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
                      <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="ch-font-display text-base font-bold leading-snug text-white">
                        {bn ? 'বিক্রিয়া সতর্কতা' : 'Interaction Screening'}
                      </p>
                      <p className="mt-0.5 text-xs font-medium leading-relaxed text-[#F1F5F9]">
                        {bn
                          ? 'একাধিক ওষুধের ঝুঁকি তাৎক্ষণিক শনাক্ত'
                          : 'Spots conflicting medicines early'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3.5 rounded-2xl bg-[#78350F] p-4 text-white shadow-[0_12px_24px_-14px_rgba(120,53,15,0.45)] transition-transform duration-300 hover:-translate-y-0.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
                      <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="ch-font-display text-base font-bold leading-snug text-white">
                        {bn ? 'ডুপ্লিকেট জেনেরিক চেক' : 'Duplicate Generic Check'}
                      </p>
                      <p className="mt-0.5 text-xs font-medium leading-relaxed text-[#F8FAFC]">
                        {bn
                          ? 'ভিন্ন ব্র্যান্ডের একই উপাদান চিহ্নিত করে'
                          : 'Detects matching active ingredients'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </ScrollReveal>

            <ScrollReveal direction="right" className="space-y-4 lg:order-2 lg:col-span-5">
              <div className="flex items-center gap-3">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--accent)] text-white shadow-[0_10px_22px_-10px_rgba(4,108,78,0.55)]">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <span className="rounded-full border border-[var(--accent)]/35 bg-white px-3.5 py-1 text-xs font-bold tracking-wide text-[var(--accent)] shadow-xs">
                  {bn ? 'নিরাপত্তা ও সতর্কতা' : 'SAFETY CHECKS'}
                </span>
              </div>
              <h3 className="ch-font-display text-2xl font-bold leading-snug text-[var(--ink)] sm:text-[1.95rem]">
                {bn ? 'ইন্টারঅ্যাকশন ও অ্যালার্জি সতর্কতা' : 'Interaction & Allergy Warnings'}
              </h3>
              <p className="text-base leading-relaxed text-[#1E293B]">
                {bn
                  ? 'একাধিক ওষুধের সম্ভাব্য বিক্রিয়া, একই জেনেরিকের ডুপ্লিকেট ব্যবহার ও পরিচিত অ্যালার্জি আগেই চিহ্নিত করে পরিবারকে জানায়।'
                  : 'Spots potential drug interactions, duplicate generics, and known allergies early to keep your family safe.'}
              </p>
              <ul className="space-y-2.5 pt-1">
                {(bn
                  ? [
                      'গুরুতর বিক্রিয়ায় স্পষ্ট লাল সতর্কবার্তা',
                      'একই উপাদানের ডুপ্লিকেট ওষুধ শনাক্তকরণ',
                      'রোগীর অ্যালার্জি প্রোফাইলের সাথে স্বয়ংক্রিয় মিলানো',
                    ]
                  : [
                      'Clear high-priority alerts for major risks',
                      'Duplicate active-ingredient detection',
                      'Automatic check against patient allergy list',
                    ]
                ).map((item) => (
                  <li
                    key={item}
                    className="group/li flex items-start gap-2.5 text-sm font-semibold text-[var(--ink)] sm:text-[0.98rem]"
                  >
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent)] transition-transform duration-200 group-hover/li:scale-110" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </ScrollReveal>
          </div>
        </div>

        {/* Row 3: Refill List & A4 Doctor Visit Card — Warm Rose-Blush Band */}
        <div
          className="relative overflow-hidden border-b py-8 sm:py-11"
          style={{
            backgroundColor: '#F8E8EC',
            borderColor: '#DFBCC6',
          }}
        >
          <div
            aria-hidden="true"
            className="ch-ambient-drift pointer-events-none absolute -top-16 -right-16 h-80 w-80 rounded-full blur-3xl"
            style={{
              background: 'color-mix(in srgb, var(--tint-rose-border) 16%, transparent)',
              animationDelay: '-9s',
            }}
          />
          <div className="relative z-10 mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12">
            <ScrollReveal direction="left" className="space-y-4 lg:col-span-5">
              <div className="flex items-center gap-3">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--tint-rose-border)] text-white shadow-[0_10px_22px_-10px_rgba(176,72,96,0.55)]">
                  <Printer className="h-5 w-5" />
                </div>
                <span className="rounded-full border border-[var(--tint-rose-border)]/40 bg-white px-3.5 py-1 text-xs font-bold tracking-wide text-[var(--tint-rose-border)] shadow-xs">
                  {bn ? 'রিফিল ও ভিজিট কার্ড' : 'DOCTOR VISITS'}
                </span>
              </div>
              <h3 className="ch-font-display text-2xl font-bold leading-snug text-[var(--ink)] sm:text-[1.95rem]">
                {bn
                  ? 'রিফিল তালিকা ও A4 ডাক্তার ভিজিট কার্ড'
                  : 'Refill List & A4 Doctor Visit Card'}
              </h3>
              <p className="text-base leading-relaxed text-[#1E293B]">
                {bn
                  ? 'ওষুধ ফুরানোর ৭ দিন আগেই মনে করিয়ে দেয় এবং এক ক্লিকে ডাক্তারকে দেখানোর পরিষ্কার A4 ভিজিট কার্ড তৈরি করে।'
                  : 'Reminds you 7 days before stock runs out and builds a crisp printable A4 visit card for doctor appointments.'}
              </p>
              <ul className="space-y-2.5 pt-1">
                {(bn
                  ? [
                      '৭ দিনের লো-স্টক রিফিল রিমাইন্ডার তালিকা',
                      'BP ও সুগারের ৭ ও ৩০ দিনের হিস্ট্রি',
                      'এক ক্লিকে প্রিন্টযোগ্য A4 ডাক্তার ভিজিট কার্ড',
                    ]
                  : [
                      '7-day low-stock refill checklist',
                      'BP & blood sugar trends (7d & 30d)',
                      'One-click printable A4 visit card',
                    ]
                ).map((item) => (
                  <li
                    key={item}
                    className="group/li flex items-start gap-2.5 text-sm font-semibold text-[var(--ink)] sm:text-[0.98rem]"
                  >
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--tint-rose-border)] transition-transform duration-200 group-hover/li:scale-110" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </ScrollReveal>

            <ScrollReveal direction="right" delay={80} className="lg:col-span-7">
              <div className="group/media">
                <div className="relative overflow-hidden rounded-3xl bg-white shadow-[0_24px_50px_-24px_rgba(15,23,42,0.22)]">
                  <img
                    src="/images/doctor-visit.jpg"
                    alt={
                      bn
                        ? 'চিকিৎসকের সাথে ভিজিটে প্রিন্ট করা ওষুধের তালিকা নিয়ে আলোচনা করছেন রোগী ও পরিবারের সদস্য'
                        : 'Patient and family member reviewing a printed medicine visit card with a doctor'
                    }
                    className="aspect-[16/10] w-full object-cover object-top transition-transform duration-700 ease-out group-hover/media:scale-[1.03]"
                  />
                  <div
                    aria-hidden="true"
                    className="ch-photo-sheen pointer-events-none absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/25 to-transparent"
                    style={{ animationDelay: '-5s' }}
                  />
                </div>
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex items-start gap-3.5 rounded-2xl bg-[#065F46] p-4 text-white shadow-[0_12px_24px_-14px_rgba(6,95,70,0.45)] transition-transform duration-300 hover:-translate-y-0.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
                      <RefreshCw className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="ch-font-display text-base font-bold leading-snug text-white">
                        {bn ? 'আগাম রিফিল নোটিফিকেশন' : 'Early Refill Notice'}
                      </p>
                      <p className="mt-0.5 text-xs font-medium leading-relaxed text-[#E2E8F0]">
                        {bn
                          ? 'ওষুধ ফুরানোর ৭ দিন আগেই প্রস্তুত রাখে'
                          : 'Alerts 7 days before supply ends'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3.5 rounded-2xl bg-[#1E293B] p-4 text-white shadow-[0_12px_24px_-14px_rgba(30,41,59,0.45)] transition-transform duration-300 hover:-translate-y-0.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
                      <Printer className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="ch-font-display text-base font-bold leading-snug text-white">
                        {bn ? 'প্রিন্টযোগ্য ভিজিট রিপোর্ট' : 'Printable Visit Report'}
                      </p>
                      <p className="mt-0.5 text-xs font-medium leading-relaxed text-[#E2E8F0]">
                        {bn
                          ? 'এক ক্লিকে পরিষ্কার A4 ডক্টর কার্ড তৈরি'
                          : 'Generates a crisp A4 doctor card'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </ScrollReveal>
          </div>
        </div>

        {/* Row 4: Same-Generic Affordable Alternatives — Warm Honey-Amber Band */}
        <div
          className="relative overflow-hidden py-8 pb-12 sm:py-11 sm:pb-14"
          style={{ backgroundColor: '#FBF0DB' }}
        >
          <div
            aria-hidden="true"
            className="ch-ambient-drift pointer-events-none absolute -bottom-16 -left-16 h-80 w-80 rounded-full blur-3xl"
            style={{
              background: 'color-mix(in srgb, var(--warn) 16%, transparent)',
              animationDelay: '-3s',
            }}
          />
          <div className="relative z-10 mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12">
            <ScrollReveal direction="left" delay={80} className="lg:order-1 lg:col-span-7">
              <div className="group/media">
                <div className="relative overflow-hidden rounded-3xl bg-white shadow-[0_24px_50px_-24px_rgba(15,23,42,0.22)]">
                  <img
                    src="/images/medicine-table.jpg"
                    alt={
                      bn
                        ? 'টেবিলে সাজানো পরিষ্কার ওষুধের পাতা, বোতল ও প্রতিদিনের ডোজের প্রস্তুতি'
                        : 'Organized medicine strips, bottle, and daily dosage preparation on a clean table'
                    }
                    className="aspect-[16/10] w-full object-cover object-center transition-transform duration-700 ease-out group-hover/media:scale-[1.03]"
                  />
                  <div
                    aria-hidden="true"
                    className="ch-photo-sheen pointer-events-none absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/25 to-transparent"
                    style={{ animationDelay: '-1.8s' }}
                  />
                </div>
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex items-start gap-3.5 rounded-2xl bg-[#334155] p-4 text-white shadow-[0_12px_24px_-14px_rgba(51,65,85,0.45)] transition-transform duration-300 hover:-translate-y-0.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
                      <Pill className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="ch-font-display text-base font-bold leading-snug text-white">
                        {bn ? 'জেনেরিক মূল্য তুলনা' : 'Generic Price Match'}
                      </p>
                      <p className="mt-0.5 text-xs font-medium leading-relaxed text-[#E2E8F0]">
                        {bn
                          ? 'একই মাত্রার ব্র্যান্ডগুলোর দাম পাশাপাশি দেখুন'
                          : 'Compare identical strengths side by side'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3.5 rounded-2xl bg-[#046C4E] p-4 text-white shadow-[0_12px_24px_-14px_rgba(4,108,78,0.45)] transition-transform duration-300 hover:-translate-y-0.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
                      <BadgePercent className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="ch-font-display text-base font-bold leading-snug text-white">
                        {bn ? 'আনুমানিক মাসিক সাশ্রয়' : 'Monthly Cost Savings'}
                      </p>
                      <p className="mt-0.5 text-xs font-medium leading-relaxed text-[#E2E8F0]">
                        {bn
                          ? 'সাশ্রয়ী বিকল্পে সম্ভাব্য ব্যয় কমার হিসাব'
                          : 'See estimated monthly savings instantly'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </ScrollReveal>

            <ScrollReveal direction="right" className="space-y-4 lg:order-2 lg:col-span-5">
              <div className="flex items-center gap-3">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--warn)] text-white shadow-[0_10px_22px_-10px_rgba(146,64,14,0.55)]">
                  <BadgePercent className="h-5 w-5" />
                </div>
                <span className="rounded-full border border-[var(--warn)]/40 bg-white px-3.5 py-1 text-xs font-bold tracking-wide text-[var(--warn)] shadow-xs">
                  {bn ? 'সাশ্রয়ী বিকল্প' : 'COST SAVINGS'}
                </span>
              </div>
              <h3 className="ch-font-display text-2xl font-bold leading-snug text-[var(--ink)] sm:text-[1.95rem]">
                {bn
                  ? 'একই উপাদানের সাশ্রয়ী বিকল্প ও আনুমানিক সাশ্রয়'
                  : 'Same-Generic Alternatives & Savings'}
              </h3>
              <p className="text-base leading-relaxed text-[#1E293B]">
                {bn
                  ? 'একই জেনেরিক, মাত্রা ও রিলিজ টাইপ মিলিয়ে কম দামের ব্র্যান্ড তুলনা করে সম্ভাব্য মাসিক সাশ্রয় দেখায়।'
                  : 'Matches identical generics, strengths, and release types to compare affordable brands and estimate monthly savings.'}
              </p>
              <ul className="space-y-2.5 pt-1">
                {(bn
                  ? [
                      'হুবহু একই জেনেরিক ও মাত্রার ব্র্যান্ড তুলনা',
                      'সংবেদনশীল (NTI) ওষুধে বাড়তি সতর্কতা চিহ্ন',
                      'আনুমানিক মাসিক ও বার্ষিক সাশ্রয়ের হিসাব',
                    ]
                  : [
                      'Exact generic & strength matching',
                      'Extra caution label on NTI medicines',
                      'Estimated monthly & yearly savings view',
                    ]
                ).map((item) => (
                  <li
                    key={item}
                    className="group/li flex items-start gap-2.5 text-sm font-semibold text-[var(--ink)] sm:text-[0.98rem]"
                  >
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--warn)] transition-transform duration-200 group-hover/li:scale-110" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <Link
                href="/medicines"
                className="group inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 text-sm font-bold text-white shadow-[0_12px_24px_-12px_rgba(4,108,78,0.55)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#03543D]"
              >
                <span>{bn ? 'ওষুধের দাম তুলনা করুন' : 'Compare medicine prices'}</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
              </Link>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* SECTION 4: Deep Indigo Caregiver Sanctuary Band */}
      <section id="caregiver" className="scroll-mt-20 relative bg-[var(--primary)] py-16 text-white sm:py-22">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-15"
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.5) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
        />
        <div className="relative mx-auto max-w-7xl px-4">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <ScrollReveal direction="left" className="space-y-4 lg:col-span-6">
              <p className="inline-flex items-center gap-1.5 rounded-full border border-white/45 bg-white/15 px-3.5 py-1 text-sm font-semibold text-white">
                <Users className="h-4 w-4" />
                <span>{bn ? 'কেয়ারগিভার ও পরিবার' : 'CAREGIVERS & FAMILIES'}</span>
              </p>
              <h2 className="text-2xl font-bold leading-snug text-white sm:text-3xl lg:text-4xl">
                {bn
                  ? 'আপনি দূরে থাকলেও, বাবা-মায়ের ওষুধের খবর থাকবে আপনার কাছে'
                  : 'Peace of mind for your parents’ care, from any distance'}
              </h2>
              <p className="text-base leading-relaxed text-white sm:text-lg">
                {bn
                  ? 'অন্য শহর বা বিদেশ থেকেও কেয়ারগিভার হিসেবে ডোজ মিস হলে সতর্কবার্তা, লো-স্টক রিফিল রিমাইন্ডার এবং Vitals দেখুন—দুজনের নিজস্ব টাইমজোন অনুযায়ী।'
                  : 'From another city or abroad, monitor missed doses, low-stock refills, and vitals—aligned cleanly to both Asia/Dhaka and your own timezone.'}
              </p>
              <div className="pt-2">
                <Link href="/register">
                  <Button variant="accent" className="group px-6">
                    <span>{bn ? 'কেয়ারগিভার হিসেবে যোগ দিন' : 'Join as a Caregiver'}</span>
                    <ArrowRight className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1" />
                  </Button>
                </Link>
              </div>
              <div className="group mt-4 overflow-hidden rounded-2xl border-[1.5px] border-white/45 bg-white/10">
                <img
                  src="/images/caregiver-remote.jpg"
                  alt={
                    bn
                      ? 'দূরে থাকা সন্তান ফোনে বাবা-মায়ের ওষুধ খাওয়ার সময় ও খবর দেখছেন'
                      : 'A caregiver checking parents’ medicine schedule remotely on a phone'
                  }
                  className="aspect-[16/10] w-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                />
              </div>
            </ScrollReveal>

            <div className="space-y-3.5 lg:col-span-6">
              {[
                {
                  Icon: Bell,
                  title: bn ? 'মিসড-ডোজ অ্যালার্ট (L1/L2)' : 'Missed-Dose Alerts (L1/L2)',
                  desc: bn
                    ? 'নির্ধারিত সময়ে ওষুধ বাদ পড়লে ধাপে ধাপে পরিবারকে সতর্ক করে।'
                    : 'Notifies linked caregivers step by step if a scheduled dose is missed.',
                },
                {
                  Icon: Globe,
                  title: bn ? 'দ্বিগুণ টাইমজোন সুবিধা' : 'Dual Timezone Support',
                  desc: bn
                    ? 'Asia/Dhaka সময় এবং আপনার অবস্থানের সময় পাশাপাশি দেখায়।'
                    : 'Shows both Asia/Dhaka and your local timezone clearly together.',
                },
                {
                  Icon: HeartPulse,
                  title: bn ? 'জরুরি স্বাস্থ্য কার্ড' : 'Emergency Health Card',
                  desc: bn
                    ? 'রক্তের গ্রুপ, অ্যালার্জি ও জরুরি নম্বর সবসময় হাতের নাগালে।'
                    : 'Blood group, allergies, and emergency phone numbers in one view.',
                },
              ].map(({ Icon, title, desc }, i) => (
                <ScrollReveal key={title} direction="right" delay={i * 90}>
                  <div className="group flex items-start gap-4 rounded-2xl border border-white/45 bg-white/12 p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-white/75 hover:bg-white/20">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/45 bg-white/15 text-white transition-transform duration-200 group-hover:scale-105">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-lg font-bold text-white">{title}</h3>
                      <p className="text-sm leading-relaxed text-white">{desc}</p>
                    </div>
                  </div>
                </ScrollReveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 5: Interactive Role Explorer Tabs */}
      <section className="border-b border-[var(--border-strong)] bg-[var(--navbar)] py-16 sm:py-22">
        <div className="mx-auto max-w-6xl space-y-8 px-4">
          <ScrollReveal>
            <div className="mx-auto max-w-2xl space-y-2 text-center">
              <p className="text-sm font-bold text-[var(--accent)]">
                {bn ? 'আলাদা ড্যাশবোর্ড' : 'TAILORED WORKSPACES'}
              </p>
              <h2 className="text-2xl font-bold text-[var(--ink)] sm:text-3xl">
                {bn ? 'লগইনের পর কোন ভূমিকায় কী পাবেন?' : 'Explore What Each Role Gets'}
              </h2>
            </div>
          </ScrollReveal>

          {/* Clean Tab Switcher */}
          <ScrollReveal>
            <div className="mx-auto flex max-w-xl flex-wrap justify-center gap-2 rounded-2xl border-[1.5px] border-[var(--border)] bg-[var(--canvas)] p-1.5">
              {roleTabs.map(({ id, label, Icon }) => {
                const isActive = activeRoleTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveRoleTab(id)}
                    className={`inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold whitespace-nowrap transition-all duration-200 ${
                      isActive
                        ? 'bg-[var(--primary)] text-white'
                        : 'text-[var(--ink)] hover:bg-[var(--card)] hover:text-[var(--primary)]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </ScrollReveal>

          {/* Active Role Detail Panel */}
          <div className="rounded-2xl border-[1.5px] border-[var(--border-strong)] bg-[var(--card)] p-6 transition-all duration-300 sm:p-10">
            <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-12">
              <div className="space-y-4 md:col-span-7">
                <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[var(--border)] bg-[var(--navbar)] px-3 py-1 text-xs font-bold text-[var(--primary)]">
                  <ActiveRoleIcon className={`h-3.5 w-3.5 ${activeRole.accentColor}`} />
                  {activeRole.badge}
                </span>
                <h3 className="text-2xl font-bold text-[var(--ink)]">{activeRole.headline}</h3>
                <p className="text-base leading-relaxed text-[var(--ink)]">{activeRole.desc}</p>
                <Link href="/register" className="inline-block pt-1">
                  <Button variant="accent" className="group px-5">
                    <span>{bn ? 'এখনই শুরু করুন' : 'Get started'}</span>
                    <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                  </Button>
                </Link>
              </div>

              <div className="space-y-2.5 md:col-span-5">
                {activeRole.highlights.map((item) => (
                  <div
                    key={item}
                    className="flex items-center gap-3 rounded-xl border-[1.5px] border-[var(--border)] bg-[var(--navbar)] p-3.5 transition-colors hover:border-[var(--accent)]"
                  >
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--safe)]" />
                    <span className="text-sm font-semibold text-[var(--ink)]">{item}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 6: Full-Width Calm Emerald 3-Step Flow */}
      <section id="how-it-works" className="scroll-mt-16 bg-[var(--accent)] py-14 text-white sm:py-18">
        <div className="mx-auto max-w-7xl space-y-10 px-4">
          <ScrollReveal>
            <div className="mx-auto max-w-2xl space-y-2 text-center">
              <p className="text-sm font-bold text-white">
                {bn ? 'কীভাবে কাজ করে' : 'HOW IT WORKS'}
              </p>
              <h2 className="text-2xl font-bold text-white sm:text-3xl">
                {bn ? 'মাত্র ৩ সহজ ধাপে শুরু করুন' : 'Start in 3 Simple Steps'}
              </h2>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {steps.map((s, i) => (
              <ScrollReveal key={s.num} delay={i * 100}>
                <div className="group h-full space-y-4 rounded-2xl border-[1.5px] border-white/55 bg-black/15 p-6 transition-all duration-200 hover:-translate-y-1 hover:border-white/80 hover:bg-black/25">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white bg-white text-base font-bold text-[var(--accent)] transition-transform duration-200 group-hover:scale-105">
                    {s.num}
                  </span>
                  <h3 className="text-xl font-bold text-white">{s.title}</h3>
                  <p className="text-sm leading-relaxed text-white">{s.desc}</p>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 7: Soft Mist Privacy & Honesty Section */}
      <section id="privacy" className="scroll-mt-20 ch-bg-dot-slate bg-[var(--canvas)] py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4">
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
            <ScrollReveal direction="left" className="space-y-3 lg:col-span-5">
              <p className="text-sm font-bold text-[var(--primary)]">
                {bn ? 'গোপনীয়তা ও নিরাপত্তা' : 'PRIVACY & SECURITY'}
              </p>
              <h2 className="text-2xl font-bold leading-snug text-[var(--ink)] sm:text-3xl">
                {bn
                  ? 'আপনার স্বাস্থ্যতথ্য শুধু আপনার ও আপনার অনুমোদিত পরিবারের'
                  : 'Your health data stays with you and your trusted family'}
              </h2>
              <p className="text-base font-medium leading-relaxed text-[var(--ink)]">
                {bn
                  ? 'রোগীর ব্যক্তিগত প্রেসক্রিপশন, ওষুধ ও Vitals সবসময় আলাদা রাখা হয়—যাতে সিস্টেম অ্যাডমিনও তা দেখতে না পারেন।'
                  : 'Prescriptions, medicines, and vitals are strictly separated so even system admins cannot view them.'}
              </p>
              <div className="group mt-4 overflow-hidden rounded-2xl border-[1.5px] border-[var(--border-strong)] bg-[var(--card)]">
                <img
                  src="/images/father-peace.jpg"
                  alt={
                    bn
                      ? 'নিশ্চিন্ত ও হাসিমুখে একজন বাবা তার ওষুধের সময়সূচি ও তথ্যের নিরাপত্তা নিয়ে স্বস্তিতে আছেন'
                      : 'A calm smiling father feeling reassured about his private medication records'
                  }
                  className="aspect-[4/3] w-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                />
              </div>
            </ScrollReveal>

            <div className="space-y-3.5 lg:col-span-7">
              {privacyPoints.map(({ Icon, title, desc, cardClass, iconClass }, i) => (
                <ScrollReveal key={title} direction="right" delay={i * 75}>
                  <div
                    className={`group flex items-start gap-4 rounded-xl border-[1.5px] border-l-4 p-4 transition-all duration-200 hover:-translate-y-0.5 ${cardClass}`}
                  >
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${iconClass}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-base font-bold text-[var(--ink)]">{title}</h3>
                      <p className="text-sm font-medium leading-relaxed text-[var(--muted)]">{desc}</p>
                    </div>
                  </div>
                </ScrollReveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 8: Final CTA & Mandatory Disclaimer */}
      <section className="border-t border-[var(--border-strong)] bg-[var(--navbar)] py-14 sm:py-20">
        <div className="mx-auto max-w-5xl px-4">
          <ScrollReveal direction="scale">
            <div className="space-y-6 rounded-3xl border-[1.5px] border-[var(--border-strong)] bg-[var(--card)] p-6 text-center sm:p-12">
              <div className="mx-auto max-w-2xl space-y-3">
                <h2 className="text-2xl font-bold text-[var(--ink)] sm:text-3xl">
                  {bn
                    ? 'আজ থেকেই পরিবারের ওষুধের সময় ও নিরাপত্তা সাজিয়ে নিন'
                    : 'Organize your family’s medicine schedule and safety today'}
                </h2>
                <p className="text-base font-medium text-[var(--ink)] sm:text-lg">
                  {bn
                    ? 'মাত্র ১ মিনিটে অ্যাকাউন্ট খুলে শুরু করুন—বিনামূল্যে ও সহজ বাংলায়।'
                    : 'Create an account in one minute—free, ad-free, and built for clarity.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3">
                <Link href="/register" className="w-full sm:w-auto">
                  <Button variant="accent" className="group w-full px-7 sm:w-auto">
                    <span>{bn ? 'নতুন অ্যাকাউন্ট খুলুন' : 'Create Free Account'}</span>
                    <ArrowRight className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1" />
                  </Button>
                </Link>
                <Link href="/login" className="w-full sm:w-auto">
                  <Button variant="secondary" className="w-full px-7 sm:w-auto">
                    {bn ? 'আমার অ্যাকাউন্টে লগইন' : 'Login to My Account'}
                  </Button>
                </Link>
              </div>

              <div className="mx-auto max-w-3xl pt-2 text-left">
                <Disclaimer variant="card" />
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>
    </div>
  );
}
