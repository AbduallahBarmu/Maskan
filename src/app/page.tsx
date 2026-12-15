import Link from 'next/link';
import { Avatar } from '@/components/Avatar';
import { FeatureList } from '@/components/FeatureList';
import { GoldDivider } from '@/components/GoldDivider';
import { Icon } from '@/components/Icon';
import { Pattern } from '@/components/Pattern';
import { Photo } from '@/components/Photo';
import { SiteShell } from '@/components/SiteShell';
import { VerifiedBadge } from '@/components/VerifiedBadge';
import { HeroSearch } from '@/features/landing/HeroSearch';
import { ListingCard } from '@/features/listings/ListingCard';
import { getListings } from '@/lib/listings';
import { ARABIC_SAMPLE_LISTING, routes } from '@/lib/routes';
import type { Feature } from '@/types/listing';

const ways = [
  {
    photo: { src: '/images/room-university.jpg', alt: "A room in a woman's home" },
    eyebrow: 'Stay',
    title: "A room in a woman's home",
    body: 'Free or paid rooms with hosts who passed the same ID check as you.',
    cta: 'Find a stay',
    href: routes.search,
  },
  {
    photo: { src: '/images/istanbul.jpg', alt: 'Companions on your route' },
    eyebrow: 'Travel together',
    title: 'Companions on your route',
    body: 'Share your route city by city and ask to join women heading the same way.',
    cta: 'See travel plans',
    href: routes.plans,
  },
  {
    photo: { src: '/images/belong-meal.jpg', alt: 'Meet women in your city' },
    eyebrow: 'Belong',
    title: 'Meet women in your city',
    body: 'Study circles, food walks, workshops and shared meals.',
    cta: 'See events',
    href: routes.events,
  },
];

const trustSteps = [
  { title: 'Check once', body: 'Your ID and a live selfie. Hosts and guests never see them.' },
  {
    title: 'Choose with care',
    body: 'See who she is, her reviews and her house rules before you ask.',
  },
  {
    title: 'Stay supported',
    body: 'Report at any time. Urgent reports get an answer within 4 hours.',
  },
  {
    title: 'Keep family informed',
    body: 'Share your city, dates and arrival with up to 3 people you trust.',
  },
];

const hostPerks: Feature[] = [
  { icon: 'coin', label: 'Free or paid, per night, week or month' },
  { icon: 'users', label: 'Only verified women can ask' },
  { icon: 'lock', label: 'Your address stays hidden until you accept' },
  { icon: 'moon', label: 'Show prayer space, halal kitchen and house rules' },
];

export default async function LandingPage() {
  const listings = await getListings();

  return (
    <SiteShell
      variant="public"
      languageLink={{ href: routes.listingAr(ARABIC_SAMPLE_LISTING), label: 'العربية', lang: 'ar' }}
    >
      <main className="wrap main">
        <section className="hero">
          <div className="col" style={{ gap: 28 }}>
            <span className="eyebrow">For women only · every member verified</span>
            <h1 className="h1">
              Stay with sisters <em>who feel like home</em>
            </h1>
            <p className="lead">
              A trusted hosting network for Muslim women travelers, verified hosts, halal-friendly
              homes, and safe spaces
            </p>
            <HeroSearch />
            <div className="trustline">
              <span>
                <Icon name="shield" size={20} />
                ID and live selfie for everyone
              </span>
              <span>
                <Icon name="lock" size={20} />
                Exact address only after you are accepted
              </span>
              <span>
                <Icon name="flag" size={20} />
                Urgent reports answered in 4 hours
              </span>
            </div>
          </div>
          <div className="hero-art">
            <Photo
              className="arch"
              src="/images/hero-breakfast.jpg"
              alt="Women laughing over breakfast"
              sizes="(max-width: 959px) 100vw, 600px"
              eager
            />
            <div className="float" style={{ left: 0, bottom: 0 }}>
              <Avatar name="Maryam" photo="/images/host-maryam.jpg" verified />
              <div className="col-s" style={{ gap: 0 }}>
                <span className="b">Maryam, host in Fatih</span>
                <span className="small">Checked 12 Nov · replies in [time]</span>
              </div>
            </div>
            <div className="float f2" style={{ right: -16, top: 72 }}>
              <span className="tag tag-teal">
                <Icon name="shield" size={16} />
                Fully women-only home
              </span>
            </div>
          </div>
        </section>

        <GoldDivider />

        <section className="col" style={{ gap: 40 }}>
          <div className="col center" style={{ gap: 12 }}>
            <span className="eyebrow">Three ways to use Maskan</span>
            <h2 className="h2">Stay, travel and belong</h2>
          </div>
          <div className="g3">
            {ways.map((way) => (
              <article key={way.eyebrow} className="way">
                <Photo
                  className="arch"
                  src={way.photo.src}
                  alt={way.photo.alt}
                  sizes="(max-width: 959px) 100vw, 400px"
                />
                <span className="eyebrow gold">{way.eyebrow}</span>
                <h3 className="h3">{way.title}</h3>
                <p className="meta">{way.body}</p>
                <Link className="link" href={way.href}>
                  {way.cta}
                  <Icon name="arrowRight" />
                </Link>
              </article>
            ))}
          </div>
        </section>

        <section className="col" style={{ gap: 28 }}>
          <div className="between">
            <div className="col-s">
              <span className="eyebrow">Istanbul</span>
              <h2 className="h2">Sisters who open their homes</h2>
            </div>
            <Link className="btn btn-line" href={routes.search}>
              See all stays
              <Icon name="arrowRight" />
            </Link>
          </div>
          <div className="g4">
            {listings.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
        </section>

        <section className="panel dark" id="trust">
          <Pattern tone="gold" />
          <div className="col" style={{ gap: 40 }}>
            <div className="col" style={{ gap: 12, maxWidth: 640 }}>
              <span className="eyebrow">How trust works</span>
              <h2 className="h2">Every woman here has been checked</h2>
              <p>
                Not just hosts. Every guest, companion and organizer passes the same check before
                she can book, host or message.
              </p>
            </div>
            <div className="g4">
              {trustSteps.map((step, i) => (
                <div key={step.title} className="step">
                  <b>{i + 1}</b>
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                </div>
              ))}
            </div>
            <div className="row" style={{ gap: '16px 28px' }}>
              <VerifiedBadge label="Verified" detail="ID and selfie matched" />
              <VerifiedBadge
                tier="trusted"
                label="Trusted"
                detail="3 good stays, no upheld report"
              />
            </div>
          </div>
        </section>

        <section className="g2" style={{ gap: 56, alignItems: 'center' }}>
          <Photo
            className="arch ratio-34"
            src="/images/host-portrait.jpg"
            alt="A host smiling in her living room"
            sizes="(max-width: 639px) 100vw, 600px"
          />
          <div className="col" style={{ gap: 20 }}>
            <span className="eyebrow gold">For hosts</span>
            <h2 className="h2">Open your home, on your terms</h2>
            <p className="lead">
              Host for reward or for income. You read every request and choose who stays.
            </p>
            <FeatureList items={hostPerks} tone="gold" />
            <div className="row">
              <Link className="btn btn-gold" href={routes.hosting}>
                Create a listing
              </Link>
              <Link className="btn btn-ghost" href={routes.hosting}>
                Read host guidelines
              </Link>
            </div>
          </div>
        </section>

        <section className="panel ivory center" id="welcome">
          <Pattern fade />
          <div className="col center" style={{ gap: 16, maxWidth: 680, marginInline: 'auto' }}>
            <span className="eyebrow">Our community</span>
            <h2 className="h2">Every woman is welcome</h2>
            <GoldDivider short />
            <p className="lead" style={{ textAlign: 'center' }}>
              Muslim or not, every member agrees to keep Maskan women-only and to respect each home,
              such as quiet at prayer times or no alcohol.
            </p>
            <Link className="btn btn-teal" href={routes.join}>
              Join Maskan
            </Link>
          </div>
        </section>
      </main>
    </SiteShell>
  );
}
