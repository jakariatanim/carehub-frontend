'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  BellRing,
  CalendarClock,
  CheckCircle2,
  EyeOff,
  FileText,
  Globe,
  HeartPulse,
  History,
  LayoutGrid,
  Lock,
  Moon,
  Pill,
  Printer,
  RefreshCw,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  UserCheck,
  Users,
  Wallet,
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
      Icon: Users,
      label: bn ? '৩টি ভূমিকা' : '3 Roles',
      sub: bn ? 'রোগী, কেয়ারগিভার ও অ্যাডমিন' : 'Patient, Caregiver & Admin',
      cardClass: 'bg-[var(--tint-indigo)] border-[var(--tint-indigo-border)]',
      iconClass: 'bg-[var(--primary)] text-white',
    },
    {
      Icon: Globe,
      label: bn ? 'বাংলা ও English' : 'Bangla & English',
      sub: bn ? 'সহজ ভাষা ও ৩-ধাপ ফন্ট সাইজ' : 'Simple wording & 3-step text size',
      cardClass: 'bg-[var(--tint-emerald)] border-[var(--tint-emerald-border)]',
      iconClass: 'bg-[var(--accent)] text-white',
    },
    {
      Icon: Sparkles,
      label: bn ? 'সম্পূর্ণ বিনামূল্যে' : 'Completely Free',
      sub: bn ? 'বিজ্ঞাপন ও ট্র্যাকারমুক্ত' : 'No ads or third-party trackers',
      cardClass: 'bg-[var(--tint-amber)] border-[var(--tint-amber-border)]',
      iconClass: 'bg-[var(--warn)] text-white',
    },
    {
      Icon: ShieldCheck,
      label: bn ? 'পরিবারকেন্দ্রিক সুরক্ষা' : 'Family-First Safety',
      sub: bn ? 'দ্বিগুণ টাইমজোন ও ইনভাইট কোড' : 'Dual timezone & invite codes',
      cardClass: 'bg-[var(--tint-teal)] border-[var(--tint-teal-border)]',
      iconClass: 'bg-[var(--tint-teal-border)] text-white',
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
      {/* SECTION 1: Editorial Soft Mist Healthcare Hero with Authentic Father & Son Photo */}
      <section className="ch-bg-dot-emerald relative bg-[var(--canvas)] pt-10 pb-14 sm:pt-14 sm:pb-20 lg:pt-16 lg:pb-24">
        <div className="mx-auto max-w-7xl px-4">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Left Copy */}
            <div className="space-y-6 lg:col-span-6">
              <p className="ch-hero-in inline-flex items-center gap-2 rounded-full border-[1.5px] border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)] px-4 py-1.5 text-sm font-bold text-[var(--ink)]">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                <span>
                  {bn ? 'বাংলাদেশের পরিবারের ওষুধ ও স্বাস্থ্য যত্ন' : 'Family Medication Care for Bangladesh'}
                </span>
              </p>

              <h1 className="ch-hero-in-delay-1 text-3xl font-bold leading-[1.26] tracking-tight text-[var(--ink)] sm:text-4xl lg:text-[2.7rem]">
                {bn ? (
                  <>
                    বাবা-মায়ের ওষুধের সময়,{' '}
                    <span className="text-[var(--accent)]">নিরাপত্তা</span> ও{' '}
                    <span className="text-[var(--primary)]">সাশ্রয়</span>—সব এক জায়গায়
                  </>
                ) : (
                  <>
                    Medication schedules,{' '}
                    <span className="text-[var(--accent)]">safety</span>, and{' '}
                    <span className="text-[var(--primary)]">savings</span> for your family
                  </>
                )}
              </h1>

              <p className="ch-hero-in-delay-2 max-w-xl text-base font-medium leading-relaxed text-[var(--ink)] sm:text-lg">
                {bn
                  ? 'সকাল-দুপুর-বিকেল-রাতের ওষুধ মনে রাখা, ডোজ বাদ পড়লে পরিবারকে জানানো, ইন্টারঅ্যাকশন সতর্কতা এবং একই জেনেরিকের সাশ্রয়ী বিকল্প—সবই সহজ বাংলায় ও সম্পূর্ণ নিরাপদে।'
                  : 'Track morning, noon, evening, and night doses, alert family on missed doses, check interactions, and explore affordable same-generic alternatives—simply and safely.'}
              </p>

              <div className="ch-hero-in-delay-3 flex flex-wrap items-center gap-3 pt-1">
                <Link href="/register" className="w-full sm:w-auto">
                  <Button variant="accent" className="group w-full px-6 sm:w-auto">
                    <span>{bn ? 'বিনামূল্যে শুরু করুন' : 'Get Started Free'}</span>
                    <ArrowRight className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1" />
                  </Button>
                </Link>
                <Link href="/login" className="w-full sm:w-auto">
                  <Button variant="secondary" className="w-full px-6 sm:w-auto">
                    {bn ? 'লগইন করুন' : 'Login'}
                  </Button>
                </Link>
              </div>

              <div className="ch-hero-in-delay-3 flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-sm font-semibold text-[var(--ink)]">
                {[
                  bn ? 'বিনামূল্যে ব্যবহার' : 'Free to use',
                  bn ? 'বিজ্ঞাপনমুক্ত' : 'Ad-free',
                  bn ? 'সহজ বাংলা ও English' : 'Bangla & English',
                ].map((label) => (
                  <span key={label} className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--safe)]" />
                    {label}
                  </span>
                ))}
              </div>
            </div>

            {/* Right Authentic Photograph + Floating Status Pill */}
            <div className="ch-hero-visual relative lg:col-span-6">
              <div className="group relative overflow-hidden rounded-3xl border-[1.5px] border-[var(--border-strong)] bg-[var(--card)]">
                <img
                  src="/hero-care.jpg"
                  alt={
                    bn
                      ? 'একজন বাংলাদেশি ছেলে তার বাবার সাথে ট্যাবলেটে ওষুধের সময়সূচি দেখছেন'
                      : 'A Bangladeshi son calmly reviewing medicine schedule on a tablet with his father'
                  }
                  className="aspect-[4/3] w-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                />
              </div>

              {/* Subtle floating bottom status pill */}
              <div className="ch-float mt-3 flex items-center gap-3 rounded-2xl border-[1.5px] border-[var(--border-strong)] bg-[var(--card)] p-3.5 sm:absolute sm:bottom-5 sm:left-5 sm:mt-0 sm:max-w-[290px]">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--muted)]">
                    {bn ? 'আজকের ডোজ (নমুনা)' : 'Today’s Dose (Sample)'}
                  </p>
                  <p className="truncate text-sm font-bold text-[var(--ink)]">
                    {bn ? 'সকাল ০৮:০০ • খাওয়া হয়েছে' : '08:00 AM • Taken'}
                  </p>
                </div>
              </div>

              {/* Subtle top-right safety badge */}
              <div className="mt-2 hidden items-center gap-2 rounded-full border-[1.5px] border-[var(--primary)] bg-[var(--card)] px-3.5 py-2 text-xs font-bold text-[var(--primary)] sm:absolute sm:top-5 sm:right-5 sm:mt-0 sm:inline-flex">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                <span>{bn ? 'ইন্টারঅ্যাকশন সেফটি সক্রিয়' : 'Interaction Check Active'}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: Colorful Distinct Trust Pillar Boxes */}
      <section
        aria-label={bn ? 'মূল ভিত্তি' : 'Core trust pillars'}
        className="border-y border-[var(--border-strong)] bg-[var(--navbar)] py-8 sm:py-10"
      >
        <div className="mx-auto max-w-7xl px-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {trustPillars.map(({ Icon, label, sub, cardClass, iconClass }, i) => (
              <ScrollReveal key={label} delay={i * 70}>
                <div
                  className={`flex h-full items-center gap-3.5 rounded-2xl border-[1.5px] p-4 transition-transform duration-200 hover:-translate-y-0.5 ${cardClass}`}
                >
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${iconClass}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-base font-bold text-[var(--ink)]">{label}</p>
                    <p className="text-sm font-medium leading-snug text-[var(--muted)]">{sub}</p>
                  </div>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 3: Cool Soft Mist Asymmetric Bento Features Showcase */}
      <section id="features" className="scroll-mt-16 bg-[var(--canvas)] py-16 sm:py-22">
        <div className="mx-auto max-w-7xl space-y-10 px-4">
          <ScrollReveal>
            <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
              <div className="max-w-2xl space-y-2">
                <p className="text-sm font-bold text-[var(--accent)]">
                  {bn ? 'মূল বৈশিষ্ট্যসমূহ' : 'CORE FEATURES'}
                </p>
                <h2 className="text-2xl font-bold leading-snug text-[var(--ink)] sm:text-3xl lg:text-[2.1rem]">
                  {bn
                    ? 'পরিবারের প্রতিদিনের ওষুধ ব্যবস্থাপনা—এক জায়গায় পরিষ্কার ও নিরাপদ'
                    : 'Clear, safe daily medication care—built for real families'}
                </h2>
              </div>
              <Link
                href="/register"
                className="group inline-flex items-center gap-1.5 text-sm font-bold text-[var(--primary)] transition-colors hover:text-[var(--accent)]"
              >
                <span>{bn ? 'অ্যাকাউন্ট খুলে ব্যবহার করুন' : 'Create account to try'}</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
              </Link>
            </div>
          </ScrollReveal>

          {/* Bento Row 1: 7-col Schedule Card + 5-col Safety Card */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <ScrollReveal direction="left" className="lg:col-span-7">
              <div className="flex h-full flex-col justify-between gap-6 rounded-2xl border-[1.5px] border-[var(--border)] bg-[var(--card)] p-6 transition-all duration-200 hover:-translate-y-1 hover:border-[var(--primary)] sm:p-8">
                <div className="space-y-3">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--primary)] text-white">
                    <BellRing className="h-5 w-5" />
                  </div>
                  <h3 className="text-xl font-bold text-[var(--ink)] sm:text-2xl">
                    {bn
                      ? 'সময়মতো ওষুধের অ্যালার্ম ও ডাবল-ট্যাপ সুরক্ষা'
                      : 'Timely Alarms & Double-Tap Safety Guard'}
                  </h3>
                  <p className="text-base leading-relaxed text-[var(--ink)]">
                    {bn
                      ? 'সকাল, দুপুর, বিকেল-সন্ধ্যা, রাত ও প্রয়োজনভিত্তিক (PRN) ওষুধের সহজ রিমাইন্ডার। ভুল করে ২০ মিনিটের মধ্যে দুইবার “খেয়েছি” চাপলে সতর্ক করে। সাথে আছে অফলাইন ব্রাউজার অ্যালার্ম টোন (Soft Chime, Classic Bell ইত্যাদি)।'
                      : 'Morning, noon, evening, night, and PRN reminders. Warns immediately if “Taken” is tapped twice within 20 minutes. Includes offline browser alarm tones (Soft Chime, Classic Bell, etc.).'}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    {
                      slot: bn ? 'সকাল' : 'Morning',
                      time: bn ? '৫ – ১২' : '5–12',
                      SlotIcon: Sunrise,
                      boxClass: 'bg-[var(--tint-emerald)] border-[var(--tint-emerald-border)]',
                      iconClass: 'text-[var(--accent)]',
                    },
                    {
                      slot: bn ? 'দুপুর' : 'Noon',
                      time: bn ? '১২ – ৪' : '12–4',
                      SlotIcon: Sun,
                      boxClass: 'bg-[var(--tint-amber)] border-[var(--tint-amber-border)]',
                      iconClass: 'text-[var(--warn)]',
                    },
                    {
                      slot: bn ? 'বিকেল/সন্ধ্যা' : 'Evening',
                      time: bn ? '৪ – ৮' : '4–8',
                      SlotIcon: Sunset,
                      boxClass: 'bg-[var(--tint-rose)] border-[var(--tint-rose-border)]',
                      iconClass: 'text-[var(--danger)]',
                    },
                    {
                      slot: bn ? 'রাত ও PRN' : 'Night/PRN',
                      time: bn ? '৮ – ৫' : '8–5',
                      SlotIcon: Moon,
                      boxClass: 'bg-[var(--tint-indigo)] border-[var(--tint-indigo-border)]',
                      iconClass: 'text-[var(--primary)]',
                    },
                  ].map(({ slot, time, SlotIcon, boxClass, iconClass }) => (
                    <div
                      key={slot}
                      className={`flex flex-col items-center gap-1 rounded-xl border-[1.5px] p-3 text-center transition-transform duration-200 hover:-translate-y-0.5 ${boxClass}`}
                    >
                      <SlotIcon className={`h-5 w-5 ${iconClass}`} aria-hidden="true" />
                      <p className="text-sm font-bold text-[var(--ink)]">{slot}</p>
                      <p className="text-xs font-semibold text-[var(--muted)]">{time}</p>
                    </div>
                  ))}
                </div>
              </div>
            </ScrollReveal>

            <ScrollReveal direction="right" delay={90} className="lg:col-span-5">
              <div className="flex h-full flex-col justify-between gap-5 rounded-2xl border-[1.5px] border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)] p-6 transition-all duration-200 hover:-translate-y-1 sm:p-8">
                <div className="space-y-3">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--accent)] text-white">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <h3 className="text-xl font-bold text-[var(--ink)]">
                    {bn ? 'ইন্টারঅ্যাকশন ও অ্যালার্জি সতর্কতা' : 'Interaction & Allergy Alerts'}
                  </h3>
                  <p className="text-sm font-medium leading-relaxed text-[var(--ink)]">
                    {bn
                      ? 'একাধিক ওষুধের সম্ভাব্য বিক্রিয়া, ডুপ্লিকেট জেনেরিক ও পরিচিত অ্যালার্জি আগেই চিহ্নিত করে। (২৭টি সিড রুল এখনো ড্রাফট অবস্থায় আছে।)'
                      : 'Flags potential interactions, duplicate generics, and allergies early. (27 seeded rules are marked draft.)'}
                  </p>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center gap-2.5 rounded-lg border-[1.5px] border-[var(--danger)] bg-[var(--card)] p-3">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--danger)]" />
                    <span className="text-sm font-bold text-[var(--danger)]">
                      {bn ? 'লাল — গুরুতর ঝুঁকি' : 'Red — Major Risk'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 rounded-lg border-[1.5px] border-[var(--warn)] bg-[var(--card)] p-3">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--warn)]" />
                    <span className="text-sm font-bold text-[var(--warn)]">
                      {bn ? 'হলুদ — সতর্কতা / ডুপ্লিকেট' : 'Amber — Caution / Duplicate'}
                    </span>
                  </div>
                  <Disclaimer
                    variant="card"
                    className="border-[var(--tint-emerald-border)] bg-[var(--card)]"
                  />
                </div>
              </div>
            </ScrollReveal>
          </div>

          {/* Bento Row 2: 5-col Refill & Visit Card + 7-col Generic Savings */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <ScrollReveal direction="left" className="lg:col-span-5">
              <div className="flex h-full flex-col gap-5 rounded-2xl border-[1.5px] border-[var(--border)] bg-[var(--card)] p-6 transition-all duration-200 hover:-translate-y-1 hover:border-[var(--primary)] sm:p-8">
                <div className="space-y-3">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border-[1.5px] border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] text-[var(--primary)]">
                    <Printer className="h-5 w-5" />
                  </div>
                  <h3 className="text-xl font-bold text-[var(--ink)]">
                    {bn ? 'রিফিল তালিকা ও A4 ভিজিট কার্ড' : 'Refill List & A4 Visit Card'}
                  </h3>
                  <p className="text-sm font-medium leading-relaxed text-[var(--ink)]">
                    {bn
                      ? 'ডাক্তার দেখানোর প্রস্তুতি ও ওষুধ ফুরানোর সতর্কতা এক সাথে।'
                      : 'Prepare for doctor visits and track low stock effortlessly.'}
                  </p>
                </div>

                <div className="space-y-3">
                  {[
                    {
                      Icon: RefreshCw,
                      boxClass: 'bg-[var(--tint-amber)] border-[var(--tint-amber-border)]',
                      iconClass: 'bg-[var(--warn)] text-white',
                      title: bn ? '৭ দিনের রিফিল তালিকা' : '7-Day Refill List',
                    },
                    {
                      Icon: HeartPulse,
                      boxClass: 'bg-[var(--tint-emerald)] border-[var(--tint-emerald-border)]',
                      iconClass: 'bg-[var(--accent)] text-white',
                      title: bn ? 'BP ও সুগার হিস্ট্রি (৭ ও ৩০ দিন)' : 'BP & Sugar History (7d & 30d)',
                    },
                    {
                      Icon: Printer,
                      boxClass: 'bg-[var(--tint-indigo)] border-[var(--tint-indigo-border)]',
                      iconClass: 'bg-[var(--primary)] text-white',
                      title: bn ? 'এক ক্লিকে A4 ডাক্তার ভিজিট কার্ড' : 'One-Click A4 Doctor Visit Card',
                    },
                  ].map(({ Icon, boxClass, iconClass, title }) => (
                    <div
                      key={title}
                      className={`flex items-center gap-3 rounded-xl border-[1.5px] p-3.5 transition-transform duration-200 hover:-translate-y-0.5 ${boxClass}`}
                    >
                      <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${iconClass}`}>
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="text-sm font-bold text-[var(--ink)]">{title}</span>
                    </div>
                  ))}
                </div>

                <div className="group mt-auto overflow-hidden rounded-2xl border-[1.5px] border-[var(--border)] bg-[var(--navbar)]">
                  <img
                    src="/images/doctor-visit.jpg"
                    alt={
                      bn
                        ? 'চিকিৎসকের সাথে ভিজিটে প্রিন্ট করা ওষুধের তালিকা নিয়ে আলোচনা করছেন রোগী ও পরিবারের সদস্য'
                        : 'Patient and family member reviewing a printed medicine visit card with a doctor'
                    }
                    className="aspect-[16/10] w-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                  />
                </div>
              </div>
            </ScrollReveal>

            <ScrollReveal direction="right" delay={90} className="lg:col-span-7">
              <div className="flex h-full flex-col justify-between gap-5 rounded-2xl border-[1.5px] border-[var(--border)] bg-[var(--card)] p-6 transition-all duration-200 hover:-translate-y-1 hover:border-[var(--accent)] sm:p-8">
                <div className="space-y-3">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border-[1.5px] border-[var(--tint-emerald-border)] bg-[var(--tint-emerald)] text-[var(--accent)]">
                    <Wallet className="h-5 w-5" />
                  </div>
                  <h3 className="text-xl font-bold text-[var(--ink)] sm:text-2xl">
                    {bn
                      ? 'একই উপাদানের সাশ্রয়ী বিকল্প ও আনুমানিক সাশ্রয়'
                      : 'Same-Composition Alternatives & Savings'}
                  </h3>
                  <p className="text-base leading-relaxed text-[var(--ink)]">
                    {bn
                      ? 'একই জেনেরিক, মাত্রা ও রিলিজ টাইপ মিলিয়ে সাশ্রয়ী বিকল্পের তুলনা করে সম্ভাব্য মাসিক সাশ্রয় দেখায়। সংবেদনশীল (NTI) ওষুধে আলাদা সতর্কতা থাকে।'
                      : 'Compares identical generics, strengths, and release types to estimate monthly savings, with extra caution flags for NTI medicines.'}
                  </p>
                </div>

                <div className="group overflow-hidden rounded-2xl border-[1.5px] border-[var(--border)] bg-[var(--navbar)]">
                  <img
                    src="/images/medicine-table.jpg"
                    alt={
                      bn
                        ? 'টেবিলে সাজানো পরিষ্কার ওষুধের পাতা, বোতল ও প্রতিদিনের ডোজের প্রস্তুতি'
                        : 'Organized medicine strips, bottle, and daily dosage preparation on a clean table'
                    }
                    className="aspect-[16/9] w-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.03] sm:aspect-[21/9]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border-[1.5px] border-[var(--border-strong)] bg-[var(--navbar)] p-4">
                    <p className="text-xs font-semibold text-[var(--muted)]">
                      {bn ? 'নমুনা ব্র্যান্ড ক' : 'Sample Brand A'}
                    </p>
                    <p className="text-lg font-bold text-[var(--ink)]">
                      {bn ? 'ট্যাবলেট ৫০০ মি.গ্রা.' : 'Tablet 500 mg'}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-[var(--muted)]">
                      {bn ? '৳ -- / পিস • তুলনামূলক বেশি দাম' : '৳ -- / unit • Higher cost'}
                    </p>
                  </div>
                  <div className="rounded-xl border-2 border-[var(--accent)] bg-[var(--tint-emerald)] p-4">
                    <p className="text-xs font-bold text-[var(--accent)]">
                      {bn ? 'একই জেনেরিক • সাশ্রয়ী' : 'Same Generic • Lower Cost'}
                    </p>
                    <p className="text-lg font-bold text-[var(--ink)]">
                      {bn ? 'নমুনা ব্র্যান্ড খ' : 'Sample Brand B'}
                    </p>
                    <p className="mt-1 text-sm font-bold text-[var(--accent)]">
                      {bn ? 'ডাক্তারের পরামর্শে যাচাই' : 'Verify with doctor'}
                    </p>
                  </div>
                </div>

                <Disclaimer variant="price" lastVerifiedAt={null} />
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* SECTION 4: Deep Indigo Caregiver Sanctuary Band */}
      <section className="relative bg-[var(--primary)] py-16 text-white sm:py-22">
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
      <section className="ch-bg-dot-slate bg-[var(--canvas)] py-16 sm:py-20">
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
