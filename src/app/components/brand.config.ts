/**
 * Everything brand-specific lives here, so the name, copy and CEO details
 * change in one place. Pictures go in the public/images/ folder.
 */
export const BRAND = {
  name: 'PITSTOP',
  tagline: 'Quality Lineup for the Everyday Comfort and Fashion',

  // the moving text band under the hero
  notices: [
    'Support hours from 8AM to 11PM',
    'Quality Lineup for the Everyday Comfort and Fashion',
    'Follow us on Instagram',
  ],

  // shown on the admin Service Center page (change to your real email)
  supportEmail: 'support@example.com',
  supportHours: '8AM to 11PM, every day',

  // the note at the bottom of the home page
  ceo: {
    name: 'Dan Dela Cruz',
    title: 'Founder & CEO',
    photo: '/images/ceo.jpg',
    signature: '/images/signature.png',
    // 'dark' = signed in black/blue ink (it gets turned white on the dark page)
    // 'light' = the signature image is already white
    signatureInk: 'dark' as 'dark' | 'light',
    heading: 'Picked by hand. Worn by us first.',
    message:
      'Every piece on this shelf passed one test: would we wear it out ourselves? ' +
      'If the answer is no, it does not make the drop. We prioritize quality over quantity. ' +
      'Thank you for trusting us with your rotation.',
    signOff: 'Quality Line,',
  },
};