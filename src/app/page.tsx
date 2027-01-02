'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BadgePercent,
  Bell,
  BellRing,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  EyeOff,
  FileText,
  Globe,
  HeartHandshake,
  History,
  KeyRound,
  LayoutGrid,
  Lock,
  Pill,
  Printer,
  RefreshCw,
  Settings,
  Shield,
  ShieldCheck,
  UserCheck,
  UserX,
  Volume2,
  X,
} from 'lucide-react';
import { roleHomePath, useApp } from '@/lib/app-context';
import { Card } from '@/components/ui/card';
import { Disclaimer } from '@/components/ui/disclaimer';
import { ScrollReveal } from '@/components/ui/scroll-reveal';

export default function HomePage() {
  const { user, authReady, lang } = useApp();
  const bn = lang === 'bn';
  const [showPublicHome, setShowPublicHome] = useState(false);
  const privacySectionRef = useRef<HTMLElement>(null);
  const privacyPhotoRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('home=1')) {
      setShowPublicHome(true);
    }
  }, []);

  useEffect(() => {
    const section = privacySectionRef.current;
    const photo = privacyPhotoRef.current;
    if (!section || !photo) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      photo.style.transform = 'translate3d(0, 0, 0)';
      return;
    }

    let rafId = 0;
    const update = () => {
      rafId = 0;
      const rect = section.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      const total = vh * 0.72 + rect.height * 0.45;
      const progress = Math.min(1, Math.max(0, (vh * 0.78 - rect.top) / total));
      const shift = (progress - 0.5) * -14;
      photo.style.transform = `translate3d(0, ${shift.toFixed(2)}px, 0) scale(1.06)`;
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [authReady, user, showPublicHome]);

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
        backgroundColor: 'color-mix(in srgb, var(--solid-rose) 8%, white)',
        borderColor: 'color-mix(in srgb, var(--solid-rose) 24%, white)',
      },
      iconClass: 'bg-[var(--solid-rose)] text-white shadow-sm',
    },
  ];

  const roleCards = [
    {
      id: 'PATIENT' as const,
      anchorId: undefined,
      eyebrow: 'Patient',
      Icon: CalendarClock,
      iconClass: 'bg-[var(--accent)] text-white',
      eyebrowClass: 'text-[var(--accent)]',
      image: '/images/patient-role.jpg',
      imageAlt: bn
        ? 'একজন হাসিমুখের মা টেবিলে বসে মোবাইলে ওষুধের সময়সূচি ও পিল বক্স দেখছেন'
        : 'A smiling Bangladeshi mother checking her daily medicine schedule beside a pill organizer',
      title: bn
        ? 'বড় লেখায় সহজ ও নিশ্চিন্ত ওষুধের রুটিন'
        : 'Simple, large-text daily routine',
      ctaHref: '/register?role=PATIENT',
      dos: bn
        ? [
            'প্রতিদিন নিজের ওষুধের তালিকা দেখে সহজেই “খেয়েছি” চাপুন।',
            'রক্তচাপ-সুগার, প্রেসক্রিপশন ও জরুরি স্বাস্থ্য কার্ড রাখুন।',
            'ডাক্তার দেখানোর আগে প্রিন্ট করা কার্ড সাথে নিন।',
            'প্রয়োজনে সেটিংস থেকে কেয়ারগিভারের সংযোগ বন্ধ করুন।',
          ]
        : [
            'Check your daily dose list and tap “Taken” with ease.',
            'Log BP/sugar, prescriptions & your emergency health card.',
            'Bring a printed visit card to every doctor appointment.',
            'Disconnect any linked caregiver anytime from Settings.',
          ],
      donts: bn
        ? [
            'ডাক্তারের পরামর্শ ছাড়া ওষুধের মাত্রা বা ব্র্যান্ড বদলাবেন না।',
            'সতর্কবার্তা এলে অনুমান করে কখনো ডাবল ডোজ নেবেন না।',
          ]
        : [
            'Never change doses or brands without your doctor’s advice.',
            'Never take a second dose on duplicate-tap warnings.',
          ],
      ctaLabel: bn ? 'রোগী হিসেবে শুরু করুন' : 'Start as a Patient',
      ctaVariant: 'accent' as const,
    },
    {
      id: 'CAREGIVER' as const,
      anchorId: undefined,
      eyebrow: 'Caregiver',
      Icon: UserCheck,
      iconClass: 'bg-[var(--primary)] text-white',
      eyebrowClass: 'text-[var(--primary)]',
      image: '/images/caregiver-remote.jpg',
      imageAlt: bn
        ? 'দূরে থাকা সন্তান ফোনে বাবা-মায়ের ওষুধ খাওয়ার সময় ও খবর দেখছেন'
        : 'A caregiver checking parents’ medicine schedule remotely on a phone',
      title: bn
        ? 'দূর থেকেও বাবা-মায়ের যত্নে পাশে থাকুন'
        : 'Stay close to parents’ care from anywhere',
      ctaHref: '/register?role=CAREGIVER',
      dos: bn
        ? [
            '৬-সংখ্যার কোডে যুক্ত হন বা বাবা-মায়ের প্রোফাইল খুলে দিন।',
            'ডোজ বাদ পড়লে ফলো-আপ করুন ও স্টক ফুরানোর আগেই কিনুন।',
            'বিদেশ থেকেও ঢাকার ও আপনার এলাকার সময় পাশাপাশি দেখুন।',
            'জরুরি অ্যালার্ট ও রিফিল তালিকা পরিবারে সমন্বয় করে রাখুন।',
          ]
        : [
            'Join via a 6-digit code or create a parent profile directly.',
            'Follow up on missed doses and restock before running out.',
            'View Asia/Dhaka and your local timezone side by side.',
            'Coordinate urgent alerts and refill lists for the family.',
          ],
      donts: bn
        ? [
            'রোগীর অনুমতির বাইরে কোনো ব্যক্তিগত স্বাস্থ্যতথ্য দেখবেন না।',
            'চিকিৎসকের পরামর্শ ছাড়া কোনো ওষুধ বদল বা বন্ধ করবেন না।',
          ]
        : [
            'Never access private health records beyond your permission.',
            'Never switch or stop medications without a doctor’s advice.',
          ],
      ctaLabel: bn ? 'কেয়ারগিভার হিসেবে যোগ দিন' : 'Join as a Caregiver',
      ctaVariant: 'primary' as const,
    },
  ];

  const steps = [
    {
      num: bn ? '১' : '1',
      title: bn ? 'অ্যাকাউন্ট খুলুন' : 'Create account',
      desc: bn
        ? 'মোবাইল নম্বর দিয়ে ১ মিনিটে বিনামূল্যে নিবন্ধন করুন।'
        : 'Sign up free in one minute using your mobile number.',
      cardClass: 'bg-[var(--accent)] border-white/30 text-white',
      numClass: 'bg-white text-[var(--accent)]',
      descClass: 'text-white/95',
    },
    {
      num: bn ? '২' : '2',
      title: bn ? 'ওষুধ ও সময় যোগ করুন' : 'Add medicines & times',
      desc: bn
        ? 'নাম, মাত্রা ও স্টক লিখলেই ডোজ ও রিমাইন্ডার তৈরি হবে।'
        : 'Enter name, dose & stock to build daily reminders.',
      cardClass: 'bg-[var(--solid-indigo)] border-white/30 text-white',
      numClass: 'bg-white text-[var(--solid-indigo)]',
      descClass: 'text-white/95',
    },
    {
      num: bn ? '৩' : '3',
      title: bn ? 'পরিবার যুক্ত করুন' : 'Connect your family',
      desc: bn
        ? '৬-সংখ্যার কোডে যুক্ত হন বা বাবা-মায়ের প্রোফাইল খুলুন।'
        : 'Link with a 6-digit code or create a parent profile.',
      cardClass: 'bg-[var(--solid-teal)] border-white/30 text-white',
      numClass: 'bg-white text-[var(--solid-teal)]',
      descClass: 'text-white/95',
    },
    {
      num: bn ? '৪' : '4',
      title: bn ? 'একসাথে ফলো-আপ করুন' : 'Follow up together',
      desc: bn
        ? 'অ্যালার্ট ও রিফিল দেখুন, A4 ভিজিট কার্ড প্রিন্ট করুন।'
        : 'Track alerts & refills, print A4 doctor visit cards.',
      cardClass: 'bg-[var(--solid-rose)] border-white/30 text-white',
      numClass: 'bg-white text-[var(--solid-rose)]',
      descClass: 'text-white/95',
    },
  ];

  const privacyPoints = [
    {
      Icon: EyeOff,
      title: bn ? 'অ্যাডমিনের কাছেও তালাবদ্ধ' : 'Locked even from admins',
      desc: bn
        ? 'প্রেসক্রিপশন, ওষুধ ও রক্তচাপ-সুগারের তথ্য শুধু আপনি ও আপনার পরিবারের—সিস্টেম অ্যাডমিনও তা দেখতে পারেন না।'
        : 'Prescriptions, medicines, and BP/sugar records stay with you and your family—hidden even from admins.',
      cardStyle: {
        backgroundColor: 'var(--primary)',
      },
      revealDirection: 'left' as const,
      animDelay: '0s',
      sheenDelay: '0s',
    },
    {
      Icon: UserX,
      title: bn ? 'নিয়ন্ত্রণ সবসময় আপনার হাতে' : 'Control always stays with you',
      desc: bn
        ? 'যেকোনো কেয়ারগিভারের অ্যাক্সেস সেটিংস থেকে এক ক্লিকেই বন্ধ করুন—সংযোগ তাৎক্ষণিকভাবে বাতিল হবে।'
        : 'Stop any caregiver’s access in one click from Settings—their link disconnects immediately.',
      cardStyle: {
        backgroundColor: 'color-mix(in srgb, var(--solid-teal) 62%, var(--ink))',
      },
      revealDirection: 'right' as const,
      animDelay: '-0.95s',
      sheenDelay: '-1.2s',
    },
    {
      Icon: KeyRound,
      title: bn ? 'লগইন ও রিসেটে বাড়তি সুরক্ষা' : 'Safer resets and active sessions',
      desc: bn
        ? 'পাসওয়ার্ড বা PIN বদলালে পুরোনো সেশন বন্ধ হয় এবং নতুন পাসওয়ার্ড ছাড়া কেউ ঢুকতে পারেন না।'
        : 'Resetting a password or PIN signs out old sessions and requires a fresh password to continue.',
      cardStyle: {
        backgroundColor: 'color-mix(in srgb, var(--solid-rose) 62%, var(--ink))',
      },
      revealDirection: 'left' as const,
      animDelay: '-1.9s',
      sheenDelay: '-2.4s',
    },
    {
      Icon: ShieldCheck,
      title: bn ? 'বিজ্ঞাপন ও গোপন ট্র্যাকারমুক্ত' : 'Free of ads and trackers',
      desc: bn
        ? 'বিনামূল্যে হলেও আপনার তথ্য বিক্রি হয় না—কোনো পপআপ বিজ্ঞাপন বা তৃতীয় পক্ষের ট্র্যাকার নেই।'
        : 'Free never means selling your data—zero popup ads or third-party trackers anywhere.',
      cardStyle: {
        backgroundColor: 'var(--accent)',
      },
      revealDirection: 'right' as const,
      animDelay: '-2.85s',
      sheenDelay: '-3.6s',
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
            { href: '/patient/prescriptions', label: bn ? 'প্রেসক্রিপশন' : 'Prescriptions', Icon: FileText },
            { href: '/patient/history', label: bn ? 'হিস্ট্রি ও রক্তচাপ' : 'History & Vitals', Icon: History },
            { href: '/patient/summary-card', label: bn ? 'ডাক্তার ভিজিট কার্ড' : 'Doctor Visit Card', Icon: Printer },
            { href: '/notifications', label: bn ? 'অ্যালার্ট সেন্টার' : 'Alert Center', Icon: Bell },
            { href: '/settings', label: bn ? 'সেটিংস ও কেয়ার সার্কেল' : 'Settings & Care Circle', Icon: Settings },
          ];

  /* ---------------- Logged-in Quick Dashboard Landing ---------------- */
  if (authReady && user && !showPublicHome) {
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
            <Link
              href={user.mustChangePassword ? '/settings' : roleHomePath(user.role)}
              className="group inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-5 py-2.5 text-base font-semibold text-[var(--on-accent)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[var(--primary)] hover:text-white focus-visible:outline-[3px] focus-visible:outline-[var(--focus)] active:translate-y-0"
            >
              <span>{bn ? 'আমার ড্যাশবোর্ডে যান' : 'Go to my dashboard'}</span>
              <ArrowRight className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1" />
            </Link>
            <Link
              href="/medicines"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--card)] px-5 py-2.5 text-base font-medium text-[var(--ink)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--primary)] hover:bg-[var(--primary)] hover:text-white focus-visible:outline-[3px] focus-visible:outline-[var(--focus)] active:translate-y-0"
            >
              <Pill className="h-5 w-5" />
              <span>{bn ? 'ওষুধ ও সাশ্রয় দেখুন' : 'Explore Medicines'}</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                setShowPublicHome(true);
                window.scrollTo({ top: 0, behavior: 'auto' });
              }}
              className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)] px-5 py-2.5 text-base font-semibold text-[var(--primary)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[var(--primary)] hover:text-white focus-visible:outline-[3px] focus-visible:outline-[var(--focus)] active:translate-y-0"
            >
              <Globe className="h-5 w-5" />
              <span>{bn ? 'মূল হোমপেজ দেখুন' : 'View Main Homepage'}</span>
            </button>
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

  /* ---------------- Public Healthcare Landing Page (also viewable while logged in) ---------------- */
  return (
    <div
      className={
        authReady && user
          ? 'relative left-1/2 -my-6 w-[100vw] -translate-x-1/2 overflow-x-clip'
          : 'w-full overflow-x-clip'
      }
    >
      {authReady && user && (
        <div className="border-b border-[var(--tint-indigo-border)] bg-[var(--tint-indigo)]">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <p className="text-sm font-semibold text-[var(--primary)] sm:text-base">
              {bn
                ? 'আপনি এখন CareHub-এর মূল ওয়েবসাইট হোমপেজ দেখছেন।'
                : 'You are viewing the main CareHub public homepage.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setShowPublicHome(false);
                window.scrollTo({ top: 0, behavior: 'auto' });
              }}
              className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-full bg-[var(--accent)] px-5 text-sm font-bold text-white transition-colors hover:bg-[var(--primary)]"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={2.2} />
              <span>{bn ? 'শর্টকাট ও ড্যাশবোর্ডে ফিরুন' : 'Back to Dashboard'}</span>
            </button>
          </div>
        </div>
      )}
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
                <Link
                  href="/register"
                  className="group inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-8 py-2.5 text-base font-semibold text-[var(--on-accent)] shadow-[0_14px_30px_-12px_rgba(4,108,78,0.55)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[var(--primary)] hover:text-white focus-visible:outline-[3px] focus-visible:outline-[var(--focus)] active:translate-y-0 sm:w-auto"
                >
                  <span>{bn ? 'বিনামূল্যে শুরু করুন' : 'Get Started Free'}</span>
                  <ArrowRight className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1" />
                </Link>
                <Link
                  href="/#how-it-works"
                  className="group inline-flex min-h-[44px] items-center justify-center gap-1.5 px-2 text-base font-bold text-[var(--primary)] underline-offset-4 transition-colors hover:text-[var(--accent)] hover:underline"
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
                className="pointer-events-none absolute top-4 right-5 -bottom-4 -left-4 rounded-t-[16rem] rounded-b-[2rem] border border-[var(--solid-emerald)]/50 bg-[var(--tint-emerald)]/70 backdrop-blur-sm transition-all duration-700 ease-out group-hover/arch:top-2.5 group-hover/arch:right-3 group-hover/arch:-bottom-2.5 group-hover/arch:-left-2.5"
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
            {trustPillars.map(({ Icon, label, subLine1, subLine2, cardStyle, iconClass }, i) => (
              <ScrollReveal key={label} delay={i * 70}>
                <div
                  style={cardStyle}
                  className="flex h-full flex-col items-center justify-start gap-3.5 rounded-2xl border p-6 text-center"
                >
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${iconClass}`}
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
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 3: Upgraded Alternating Editorial Split with Distinct Band Colors */}
      <section id="features" className="scroll-mt-24 overflow-x-clip bg-[var(--band-indigo)]">
        {/* Centered Header: Large Display Heading + Calm Subtitle */}
        <div
          className="relative overflow-hidden px-4 pt-10 pb-6 text-center sm:px-6 sm:pt-14 sm:pb-8"
          style={{
            backgroundColor: 'var(--band-header)',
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
            <p className="mx-auto mt-2.5 max-w-xl text-base font-medium leading-relaxed text-[var(--muted)] sm:text-lg">
              {bn
                ? 'পরিবারের প্রতিদিনের ওষুধ ব্যবস্থাপনা—এক জায়গায় পরিষ্কার ও নিরাপদ'
                : 'Clear, safe daily medication care—all in one place for your family'}
            </p>
          </ScrollReveal>
        </div>

        {/* Row 1: Alarms & Double-Tap Safety — Calm Lavender-Indigo Band */}
        <div
          className="relative overflow-hidden border-b py-7 sm:py-11"
          style={{
            backgroundColor: 'var(--band-indigo)',
            borderColor: 'var(--band-indigo-border)',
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
              <p className="text-base leading-relaxed text-[var(--muted)]">
                {bn
                  ? 'সঠিক সময়ে সহজ রিমাইন্ডার। ভুল করে ২০ মিনিটের মধ্যে দুইবার “খেয়েছি” চাপলে সাথে সাথে সতর্ক করে।'
                  : 'Simple on-time reminders. Warns immediately if “Taken” is tapped twice within 20 minutes.'}
              </p>
              <ul className="space-y-2.5 pt-1">
                {(bn
                  ? [
                      'সকাল থেকে রাত ও প্রয়োজনভিত্তিক ওষুধের তালিকা',
                      '২০ মিনিটের ডাবল-ট্যাপ সেফটি গার্ড',
                      'ব্রাউজার খোলা থাকলে অফলাইন অ্যালার্ম টোন',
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
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--primary)]" />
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
                  <div className="flex items-start gap-3.5 rounded-2xl bg-[var(--primary)] p-4 text-white shadow-[0_12px_24px_-14px_rgba(46,42,114,0.45)]">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
                      <Volume2 className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="ch-font-display text-base font-bold leading-snug text-white">
                        {bn ? 'অ্যালার্ম ও ভয়েস রিংটোন' : 'Alarm & Voice Tone'}
                      </p>
                      <p className="mt-0.5 text-sm font-medium leading-relaxed text-[var(--on-dark-muted)]">
                        {bn
                          ? 'ব্রাউজার খোলা থাকলে স্পষ্ট সতর্কতা'
                          : 'Clear browser alerts even offline'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3.5 rounded-2xl bg-[var(--tile-teal-dark)] p-4 text-white shadow-[0_12px_24px_-14px_rgba(15,76,92,0.45)]">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
                      <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="ch-font-display text-base font-bold leading-snug text-white">
                        {bn ? 'ভুল ডোজ প্রতিরোধ' : 'Duplicate Dose Guard'}
                      </p>
                      <p className="mt-0.5 text-sm font-medium leading-relaxed text-[var(--on-dark-muted)]">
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
          className="relative overflow-hidden border-b py-7 sm:py-11"
          style={{
            backgroundColor: 'var(--band-emerald)',
            borderColor: 'var(--band-emerald-border)',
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
                    className="aspect-[16/10] w-full object-cover object-[center_20%] transition-transform duration-700 ease-out group-hover/media:scale-[1.03]"
                  />
                  <div
                    aria-hidden="true"
                    className="ch-photo-sheen pointer-events-none absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/25 to-transparent"
                    style={{ animationDelay: '-3.5s' }}
                  />
                </div>
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex items-start gap-3.5 rounded-2xl bg-[var(--tile-rose-dark)] p-4 text-white shadow-[0_12px_24px_-14px_rgba(136,19,55,0.45)]">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
                      <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="ch-font-display text-base font-bold leading-snug text-white">
                        {bn ? 'বিক্রিয়া সতর্কতা' : 'Interaction Screening'}
                      </p>
                      <p className="mt-0.5 text-sm font-medium leading-relaxed text-white/95">
                        {bn
                          ? 'একাধিক ওষুধের ঝুঁকি তাৎক্ষণিক শনাক্ত'
                          : 'Spots conflicting medicines early'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3.5 rounded-2xl bg-[var(--tile-amber-dark)] p-4 text-white shadow-[0_12px_24px_-14px_rgba(120,53,15,0.45)]">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
                      <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="ch-font-display text-base font-bold leading-snug text-white">
                        {bn ? 'ডুপ্লিকেট জেনেরিক চেক' : 'Duplicate Generic Check'}
                      </p>
                      <p className="mt-0.5 text-sm font-medium leading-relaxed text-white/95">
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
              <p className="text-base leading-relaxed text-[var(--muted)]">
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
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent)]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </ScrollReveal>
          </div>
        </div>

        {/* Row 3: Refill List & A4 Doctor Visit Card — Warm Rose-Blush Band */}
        <div
          className="relative overflow-hidden border-b py-7 sm:py-11"
          style={{
            backgroundColor: 'var(--band-rose)',
            borderColor: 'var(--band-rose-border)',
          }}
        >
          <div
            aria-hidden="true"
            className="ch-ambient-drift pointer-events-none absolute -top-16 -right-16 h-80 w-80 rounded-full blur-3xl"
            style={{
              background: 'color-mix(in srgb, var(--solid-rose) 16%, transparent)',
              animationDelay: '-9s',
            }}
          />
          <div className="relative z-10 mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12">
            <ScrollReveal direction="left" className="space-y-4 lg:col-span-5">
              <div className="flex items-center gap-3">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--solid-rose)] text-white shadow-[0_10px_22px_-10px_rgba(176,72,96,0.55)]">
                  <Printer className="h-5 w-5" />
                </div>
                <span className="rounded-full border border-[var(--solid-rose)]/40 bg-white px-3.5 py-1 text-xs font-bold tracking-wide text-[var(--solid-rose)] shadow-xs">
                  {bn ? 'রিফিল ও ভিজিট কার্ড' : 'DOCTOR VISITS'}
                </span>
              </div>
              <h3 className="ch-font-display text-2xl font-bold leading-snug text-[var(--ink)] sm:text-[1.95rem]">
                {bn
                  ? 'রিফিল তালিকা ও A4 ডাক্তার ভিজিট কার্ড'
                  : 'Refill List & A4 Doctor Visit Card'}
              </h3>
              <p className="text-base leading-relaxed text-[var(--muted)]">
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
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--solid-rose)]" />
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
                  <div className="flex items-start gap-3.5 rounded-2xl bg-[var(--tile-emerald-dark)] p-4 text-white shadow-[0_12px_24px_-14px_rgba(6,95,70,0.45)]">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
                      <RefreshCw className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="ch-font-display text-base font-bold leading-snug text-white">
                        {bn ? 'আগাম রিফিল নোটিফিকেশন' : 'Early Refill Notice'}
                      </p>
                      <p className="mt-0.5 text-sm font-medium leading-relaxed text-[var(--on-dark-muted)]">
                        {bn
                          ? 'ওষুধ ফুরানোর ৭ দিন আগেই প্রস্তুত রাখে'
                          : 'Alerts 7 days before supply ends'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3.5 rounded-2xl bg-[var(--muted)] p-4 text-white shadow-[0_12px_24px_-14px_rgba(30,41,59,0.45)]">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
                      <Printer className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="ch-font-display text-base font-bold leading-snug text-white">
                        {bn ? 'প্রিন্টযোগ্য ভিজিট রিপোর্ট' : 'Printable Visit Report'}
                      </p>
                      <p className="mt-0.5 text-sm font-medium leading-relaxed text-[var(--on-dark-muted)]">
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
          className="relative overflow-hidden py-7 pb-10 sm:py-11 sm:pb-14"
          style={{ backgroundColor: 'var(--band-amber)' }}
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
                  <div className="flex items-start gap-3.5 rounded-2xl bg-[var(--tile-slate-dark)] p-4 text-white shadow-[0_12px_24px_-14px_rgba(51,65,85,0.45)]">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
                      <Pill className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="ch-font-display text-base font-bold leading-snug text-white">
                        {bn ? 'জেনেরিক মূল্য তুলনা' : 'Generic Price Match'}
                      </p>
                      <p className="mt-0.5 text-sm font-medium leading-relaxed text-[var(--on-dark-muted)]">
                        {bn
                          ? 'একই মাত্রার ব্র্যান্ডগুলোর দাম পাশাপাশি দেখুন'
                          : 'Compare identical strengths side by side'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3.5 rounded-2xl bg-[var(--accent)] p-4 text-white shadow-[0_12px_24px_-14px_rgba(4,108,78,0.45)]">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
                      <BadgePercent className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="ch-font-display text-base font-bold leading-snug text-white">
                        {bn ? 'আনুমানিক মাসিক সাশ্রয়' : 'Monthly Cost Savings'}
                      </p>
                      <p className="mt-0.5 text-sm font-medium leading-relaxed text-[var(--on-dark-muted)]">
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
              <p className="text-base leading-relaxed text-[var(--muted)]">
                {bn
                  ? 'একই জেনেরিক, মাত্রা ও রিলিজ টাইপ মিলিয়ে কম দামের ব্র্যান্ড তুলনা করে সম্ভাব্য মাসিক সাশ্রয় দেখায়।'
                  : 'Matches identical generics, strengths, and release types to compare affordable brands and estimate monthly savings.'}
              </p>
              <ul className="space-y-2.5 pt-1">
                {(bn
                  ? [
                      'হুবহু একই জেনেরিক ও মাত্রার ব্র্যান্ড তুলনা',
                      'সংবেদনশীল ওষুধে বাড়তি সতর্কতা চিহ্ন',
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
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--warn)]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* SECTION 4: Unified Patient & Caregiver Roles + 3-Step Start (Deep Indigo Band) */}
      <section
        id="roles"
        className="scroll-mt-24 relative overflow-hidden bg-[var(--primary)] py-10 text-white sm:py-18"
      >
        <span id="caregiver" className="scroll-mt-24 block h-0 w-0" aria-hidden="true" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-15"
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.5) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
        />
        {/* Subtle always-on ambient glow motion */}
        <div
          aria-hidden="true"
          className="ch-ambient-drift pointer-events-none absolute -top-24 -left-20 h-80 w-80 rounded-full blur-3xl"
          style={{ background: 'color-mix(in srgb, var(--accent) 26%, transparent)' }}
        />
        <div
          aria-hidden="true"
          className="ch-ambient-drift pointer-events-none absolute -right-20 -bottom-24 h-80 w-80 rounded-full blur-3xl"
          style={{
            background: 'color-mix(in srgb, var(--secondary) 32%, transparent)',
            animationDelay: '-6s',
          }}
        />

        <div className="relative mx-auto max-w-7xl space-y-10 px-4 sm:px-6">
          {/* Centered Header — warm editorial headline matching Core Features style */}
          <ScrollReveal>
            <div className="mx-auto max-w-3xl text-center">
              <h2 className="ch-font-display text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl lg:text-[2.75rem]">
                {bn ? 'একসাথে যত্ন, দুজনের সহজ ভূমিকা' : 'Shared Care, Two Simple Roles'}
              </h2>
              <p className="mx-auto mt-2.5 max-w-2xl text-base font-medium leading-relaxed text-[var(--on-dark-muted)] sm:text-lg">
                {bn
                  ? 'রোগী ও কেয়ারগিভার—কে কী করবেন, আর কীভাবে ৪ ধাপে শুরু করবেন'
                  : 'Clear roles for patients and caregivers, ready in 4 easy steps'}
              </p>
            </div>
          </ScrollReveal>

          {/* Two Side-by-Side Role Cards (Patient & Caregiver only — Admin excluded) */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:gap-8">
            {roleCards.map(
              (
                {
                  id,
                  anchorId,
                  eyebrow,
                  Icon,
                  iconClass,
                  eyebrowClass,
                  image,
                  imageAlt,
                  title,
                  dos,
                  donts,
                  ctaHref,
                  ctaLabel,
                  ctaVariant,
                },
                idx
              ) => (
                <ScrollReveal
                  key={id}
                  direction={idx === 0 ? 'left' : 'right'}
                  delay={idx * 90}
                  className="h-full"
                >
                  <article
                    id={anchorId}
                    className="flex h-full scroll-mt-24 flex-col rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 text-[var(--ink)] sm:p-6"
                  >
                    {/* Crisp Card Photo with gentle periodic sheen */}
                    <div className="relative overflow-hidden rounded-xl border border-[var(--border)] bg-white">
                      <img
                        src={image}
                        alt={imageAlt}
                        className="aspect-[16/10] w-full object-cover object-[center_20%]"
                      />
                      <div
                        aria-hidden="true"
                        className="ch-photo-sheen pointer-events-none absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-white/25 to-transparent"
                        style={{ animationDelay: idx === 0 ? '0s' : '-3.5s' }}
                      />
                    </div>

                    {/* Clean Upright Classical Role Heading */}
                    <div className="mt-5 flex items-center gap-3.5 md:min-h-[82px]">
                      <span
                        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${iconClass}`}
                      >
                        <Icon className="h-6 w-6" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 space-y-0.5">
                        <span
                          style={{
                            fontFamily: 'Arial, "Noto Sans", "Segoe UI", Helvetica, sans-serif',
                          }}
                          className={`block text-[1.05rem] font-bold not-italic leading-tight tracking-[0.04em] sm:text-[1.15rem] ${eyebrowClass}`}
                        >
                          {eyebrow}
                        </span>
                        <h3 className="ch-font-display text-xl font-bold leading-snug text-[var(--ink)] sm:text-[1.45rem]">
                          {title}
                        </h3>
                      </div>
                    </div>

                    {/* Solid Green Do's & Solid Red Don'ts Boxes — optically centered bare Check/X icons */}
                    <div className="mt-5 flex flex-1 flex-col gap-3.5">
                      <div className="flex-1 rounded-xl bg-[var(--accent)] px-4 py-4 text-white sm:px-5">
                        <p className="mb-3 text-sm font-semibold tracking-wide text-white">
                          {bn ? 'যা করবেন' : 'What you do'}
                        </p>
                        <ul className="space-y-3">
                          {dos.map((item) => (
                            <li
                              key={item}
                              className="flex items-start gap-2.5 text-[0.95rem] font-normal leading-[1.45] text-white"
                            >
                              <Check
                                className="mt-[4px] h-[16px] w-[16px] shrink-0 stroke-[2.75] text-white"
                                aria-hidden="true"
                              />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="shrink-0 rounded-xl bg-[var(--danger)] px-4 py-4 text-white sm:px-5">
                        <p className="mb-3 text-sm font-semibold tracking-wide text-white">
                          {bn ? 'যা করবেন না' : 'What to avoid'}
                        </p>
                        <ul className="space-y-3">
                          {donts.map((item) => (
                            <li
                              key={item}
                              className="flex items-start gap-2.5 text-[0.95rem] font-normal leading-[1.45] text-white"
                            >
                              <X
                                className="mt-[4px] h-[16px] w-[16px] shrink-0 stroke-[2.75] text-white"
                                aria-hidden="true"
                              />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {/* Action Button */}
                    <div className="mt-5">
                      <Link
                        href={ctaHref}
                        className={`group inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-base font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-[3px] focus-visible:outline-[var(--focus)] active:translate-y-0 ${
                          ctaVariant === 'accent'
                            ? 'bg-[var(--accent)] hover:bg-[var(--primary)]'
                            : 'bg-[var(--primary)] hover:bg-[var(--accent)]'
                        }`}
                      >
                        <span>{ctaLabel}</span>
                        <ArrowRight
                          className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1"
                          aria-hidden="true"
                        />
                      </Link>
                    </div>
                  </article>
                </ScrollReveal>
              )
            )}
          </div>

          {/* Centered 4-Step Getting Started Section — 4 Distinct Tinted Cards with gentle wave float */}
          <ScrollReveal delay={100}>
            <div id="how-it-works" className="scroll-mt-24 pt-4">
              <div className="mx-auto mb-7 max-w-2xl text-center">
                <h3 className="ch-font-display text-2xl font-bold leading-tight text-white sm:text-3xl lg:text-[2.15rem]">
                  {bn ? 'কীভাবে শুরু করবেন?' : 'How to get started?'}
                </h3>
                <p className="mx-auto mt-2 max-w-xl text-base font-medium leading-relaxed text-[var(--on-dark-muted)]">
                  {bn
                    ? 'রোগী বা কেয়ারগিভার—দুজনের জন্যই সহজ ৪টি ধাপ'
                    : 'Four easy steps designed for both patients and caregivers'}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {steps.map((s, i) => (
                  <ScrollReveal key={s.num} direction="up" delay={i * 80} className="h-full">
                    <div
                      className={`flex h-full flex-col items-center rounded-2xl border p-5 text-center sm:p-6 ${s.cardClass}`}
                    >
                      <span
                        style={{ animationDelay: `${i * 0.6}s` }}
                        className={`ch-float-card inline-flex h-12 w-12 items-center justify-center rounded-full text-xl font-bold ${s.numClass}`}
                      >
                        {s.num}
                      </span>
                      <h4 className="ch-font-display mt-3.5 text-lg font-bold leading-snug text-white sm:text-xl">
                        {s.title}
                      </h4>
                      <p className={`mt-2 text-sm font-normal leading-relaxed sm:text-[0.95rem] ${s.descClass}`}>
                        {s.desc}
                      </p>
                    </div>
                  </ScrollReveal>
                ))}
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* SECTION 5: Calm Editorial Privacy & Data Safety Section */}
      <section
        id="privacy"
        ref={privacySectionRef}
        className="scroll-mt-24 bg-[var(--card)] py-10 sm:py-18"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          {/* Header matching Core Features typography (short title + detailed tagline, no eyebrow) */}
          <ScrollReveal>
            <div className="mx-auto mb-10 max-w-3xl text-center sm:mb-12">
              <h2 className="ch-font-display text-3xl font-bold leading-tight tracking-tight text-[var(--ink)] sm:text-4xl lg:text-[2.75rem]">
                {bn ? 'তথ্য সুরক্ষা ও গোপনীয়তা' : 'Privacy & Data Safety'}
              </h2>
              <p className="mx-auto mt-2.5 max-w-2xl text-base font-medium leading-relaxed text-[var(--muted)] sm:text-lg">
                {bn
                  ? 'আপনার পরিবারের প্রেসক্রিপশন, ওষুধ ও রক্তচাপ-সুগারের তথ্য শুধু আপনার ও অনুমোদিত কেয়ারগিভারের জন্য—অ্যাডমিন, বিজ্ঞাপনদাতা বা তৃতীয় পক্ষ কারও কাছেই এই তথ্য পৌঁছায় না।'
                  : 'Your family’s prescriptions, medicines, and BP/sugar records stay strictly between you and your linked caregivers—never shared with admins, advertisers, or third parties.'}
              </p>
            </div>
          </ScrollReveal>

          {/* Balanced Height-Matched Split: Tall Portrait + 2×2 Architectural Grid */}
          <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12 lg:gap-8">
            {/* Left: Clean full-height portrait photo (no caption) */}
            <ScrollReveal direction="up" className="lg:col-span-5">
              <div className="relative h-full min-h-[320px] overflow-hidden rounded-3xl border border-[var(--border)]/35 bg-white">
                <img
                  ref={privacyPhotoRef}
                  src="/images/father-peace.jpg"
                  alt={
                    bn
                      ? 'নিশ্চিন্ত ও হাসিমুখে একজন বাবা তার ওষুধের সময়সূচি ও তথ্যের নিরাপত্তা নিয়ে স্বস্তিতে আছেন'
                      : 'A calm smiling father feeling reassured about his private medication records'
                  }
                  className="h-full w-full object-cover object-top will-change-transform"
                  style={{ transform: 'translate3d(0, 0, 0) scale(1.06)' }}
                />
              </div>
            </ScrollReveal>

            {/* Right: 2×2 Solid Brand-Colored Cards with All-Time Visible Animation */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7 lg:gap-5">
              {privacyPoints.map(
                ({ Icon, title, desc, cardStyle, revealDirection, animDelay, sheenDelay }, i) => (
                  <ScrollReveal
                    key={title}
                    direction={revealDirection}
                    delay={i * 90}
                    className="h-full"
                  >
                    <article
                      style={{ ...cardStyle, animationDelay: animDelay }}
                      className="ch-privacy-float relative flex h-full flex-col overflow-hidden rounded-2xl border border-white/25 p-5 text-white sm:p-6"
                    >
                      {/* Continuous subtle diagonal sheen sweep */}
                      <div
                        aria-hidden="true"
                        style={{ animationDelay: sheenDelay }}
                        className="ch-privacy-sheen pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-transparent via-white/20 to-transparent"
                      />

                      {/* Animated White Top Accent Bar */}
                      <span
                        aria-hidden="true"
                        style={{ animationDelay: animDelay }}
                        className="ch-privacy-bar relative z-10 mb-5 block h-[3.5px] w-10 rounded-full bg-white/90"
                      />

                      {/* Crisp Frosted-White Icon Badge with continuous breathing motion */}
                      <span
                        style={{ animationDelay: animDelay }}
                        className="ch-privacy-icon relative z-10 mb-4 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/30 bg-white/15 text-white"
                      >
                        <Icon className="h-5 w-5 stroke-[2]" aria-hidden="true" />
                      </span>

                      {/* Title & High-Contrast White Copy */}
                      <h3 className="ch-font-display relative z-10 text-[1.2rem] font-bold leading-snug text-white sm:text-[1.28rem]">
                        {title}
                      </h3>
                      <p className="relative z-10 mt-2 text-[0.95rem] font-normal leading-[1.65] text-white/90">
                        {desc}
                      </p>
                    </article>
                  </ScrollReveal>
                )
              )}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 7: Compact 3-Question FAQ Accordion */}
      <section id="faq" className="scroll-mt-24 border-t border-[var(--border)]/45 bg-[var(--navbar)] py-10 sm:py-14">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <ScrollReveal>
            <div className="mb-6 text-center sm:mb-8">
              <h2 className="ch-font-display text-2xl font-bold leading-tight text-[var(--ink)] sm:text-3xl">
                {bn ? 'সাধারণ কিছু প্রশ্ন' : 'Common Questions'}
              </h2>
              <p className="mt-1.5 text-sm font-medium text-[var(--muted)] sm:text-base">
                {bn
                  ? 'শুরু করার আগে জরুরি তিনটি বিষয় জেনে নিন'
                  : 'Three quick answers before you get started'}
              </p>
            </div>
          </ScrollReveal>

          <div className="space-y-3">
            {(bn
              ? [
                  {
                    q: 'CareHub কি সত্যিই বিনামূল্যে ও বিজ্ঞাপনমুক্ত?',
                    a: 'হ্যাঁ, CareHub পুরোপুরি বিনামূল্যে ব্যবহার করা যাবে এবং এতে কোনো বিজ্ঞাপন বা গোপন ট্র্যাকার নেই।',
                  },
                  {
                    q: 'ব্রাউজার বন্ধ থাকলে কি ওষুধের অ্যালার্ম বাজবে?',
                    a: 'না, ব্রাউজার ট্যাব খোলা থাকলে অফলাইন অ্যালার্ম টোন বাজবে। ডোজ বাদ পড়লে অনুমোদিত কেয়ারগিভার ড্যাশবোর্ডে ও অ্যালার্ট সেন্টারে সতর্কবার্তা পাবেন।',
                  },
                  {
                    q: 'বাবা-মায়ের স্মার্টফোন না থাকলে কী করব?',
                    a: 'কেয়ারগিভার হিসেবে অ্যাকাউন্ট খুলে আপনি নিজেই বাবা-মায়ের প্রোফাইল তৈরি করতে পারবেন এবং দূর থেকে ওষুধ ও রিফিলের হিসাব রাখতে পারবেন।',
                  },
                ]
              : [
                  {
                    q: 'Is CareHub really free and ad-free?',
                    a: 'Yes. CareHub is free to use with zero ads and zero third-party trackers.',
                  },
                  {
                    q: 'Will alarms ring when the browser tab is closed?',
                    a: 'No—the offline alarm tone plays while the browser tab stays open. If a dose is missed, linked caregivers receive an alert inside the app.',
                  },
                  {
                    q: 'What if my parents do not use a smartphone?',
                    a: 'Sign up as a caregiver and create their profile directly so you can manage schedules and refills from your own phone.',
                  },
                ]
            ).map(({ q, a }) => (
              <details
                key={q}
                className="group rounded-xl border border-[var(--border)] bg-[var(--card)] transition-colors open:border-[var(--primary)]"
              >
                <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-base font-bold text-[var(--ink)] transition-colors hover:text-[var(--primary)] [&::-webkit-details-marker]:hidden">
                  <span>{q}</span>
                  <ChevronDown
                    className="h-5 w-5 shrink-0 text-[var(--muted)] transition-transform duration-200 group-open:rotate-180 group-open:text-[var(--primary)]"
                    aria-hidden="true"
                  />
                </summary>
                <p className="border-t border-[var(--border)]/45 px-4 py-3.5 text-sm leading-relaxed text-[var(--muted)] sm:text-[0.95rem]">
                  {a}
                </p>
              </details>
            ))}
          </div>

          <div className="mt-7 text-center">
            <Link
              href="/faq"
              className="group inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[var(--primary)] px-7 py-2.5 text-base font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[var(--accent)] hover:text-white focus-visible:outline-[3px] focus-visible:outline-[var(--focus)] active:translate-y-0"
            >
              <span>{bn ? 'আরও প্রশ্ন জানতে এখানে ক্লিক করুন' : 'View more questions'}</span>
              <ArrowRight className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1" />
            </Link>
          </div>
        </div>
      </section>
      <section className="relative overflow-hidden bg-[var(--accent)] py-12 text-white sm:py-20">
        {/* Subtle dot matrix texture */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.12]"
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.55) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
        />
        {/* Calm drifting ambient glows (zero clutter) */}
        <div
          aria-hidden="true"
          className="ch-ambient-drift pointer-events-none absolute -top-28 -left-24 h-80 w-80 rounded-full blur-3xl"
          style={{ background: 'color-mix(in srgb, white 18%, transparent)' }}
        />
        <div
          aria-hidden="true"
          className="ch-ambient-drift pointer-events-none absolute -right-24 -bottom-28 h-80 w-80 rounded-full blur-3xl"
          style={{
            background: 'color-mix(in srgb, var(--primary) 38%, transparent)',
            animationDelay: '-7s',
          }}
        />
        {/* Delicate rotating orbital ring echoing the Hero motif */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 hidden items-center justify-center sm:flex"
        >
          <div className="ch-orbit-slow h-[520px] w-[520px] rounded-full border border-dashed border-white/15" />
        </div>

        <div className="relative z-10 mx-auto max-w-4xl px-4 text-center sm:px-6">
          <ScrollReveal direction="up">
            <h2 className="ch-font-display text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl lg:text-[2.75rem]">
              {bn
                ? 'আজ থেকেই পরিবারের ওষুধের সময় সাজিয়ে নিন'
                : 'Organize your family’s medicines today'}
            </h2>
            <p className="mx-auto mt-3.5 max-w-2xl text-base font-normal leading-relaxed text-white/95 sm:text-lg">
              {bn
                ? 'মাত্র ১ মিনিটে শুরু করুন—বিনামূল্যে, বিজ্ঞাপনমুক্ত ও সহজ বাংলায়।'
                : 'Get started in one minute—free, ad-free, and built for clarity.'}
            </p>
          </ScrollReveal>

          <ScrollReveal direction="scale" delay={100}>
            <div className="mt-8 flex flex-col items-center justify-center gap-3.5 sm:flex-row">
              <Link
                href="/register"
                className="group inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-white px-8 py-3 text-base font-bold text-[var(--accent)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[var(--primary)] hover:text-white focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-white active:translate-y-0 sm:w-auto"
              >
                <span>{bn ? 'নতুন অ্যাকাউন্ট খুলুন' : 'Create Free Account'}</span>
                <ArrowRight
                  className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </Link>

              <Link
                href="/login"
                className="inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-full border-[1.5px] border-white/80 bg-white/10 px-8 py-3 text-base font-bold text-white transition-all duration-200 hover:-translate-y-0.5 hover:border-white hover:bg-white hover:text-[var(--accent)] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-white active:translate-y-0 sm:w-auto"
              >
                {bn ? 'আমার অ্যাকাউন্টে লগইন' : 'Login to My Account'}
              </Link>
            </div>
          </ScrollReveal>

          <ScrollReveal direction="up" delay={160}>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2.5 text-sm font-medium text-white/95">
              {[
                { Icon: ShieldCheck, label: bn ? 'বিজ্ঞাপনমুক্ত' : 'Ad-free' },
                { Icon: BadgePercent, label: bn ? 'শতভাগ ফ্রি' : '100% Free' },
                { Icon: Lock, label: bn ? 'তথ্য সুরক্ষিত' : 'Private & Secure' },
              ].map(({ Icon, label }) => (
                <span key={label} className="inline-flex items-center gap-2">
                  <Icon className="h-4 w-4 shrink-0 text-white" aria-hidden="true" />
                  <span>{label}</span>
                </span>
              ))}
            </div>
          </ScrollReveal>
        </div>
      </section>
    </div>
  );
}
