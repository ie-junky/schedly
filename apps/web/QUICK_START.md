# Quick Start Guide

## Getting Started in 5 Minutes

### 1. Install Dependencies
```bash
cd /Users/campbell/source/schedly/apps/web
npm install
```

### 2. Set Environment Variables
Create `.env.local` file:
```bash
NEXT_PUBLIC_API_URL=https://schedly-api.whitelake.workers.dev
```

### 3. Run Development Server
```bash
npm run dev
```

Visit: http://localhost:3000

## Testing the Booking Flow

### Example Provider ID
You'll need a valid provider ID from your API. Example URL structure:
```
http://localhost:3000/book/[PROVIDER_ID]
```

### Complete User Journey

1. **Home Page**: `http://localhost:3000`
   - Landing page with features
   - Click "Go to Dashboard" or navigate to a booking page

2. **Service Selection**: `http://localhost:3000/book/[PROVIDER_ID]`
   - Shows provider info
   - Lists available services
   - Click "Book Now" on any service

3. **Time Selection**: `http://localhost:3000/book/[PROVIDER_ID]/[SERVICE_ID]`
   - Pick a date from calendar
   - Select available time slot
   - Click "Continue"

4. **Booking Form**: `http://localhost:3000/book/[PROVIDER_ID]/[SERVICE_ID]/confirm`
   - Fill in contact information
   - Add optional notes
   - Click "Confirm Booking"

5. **Confirmation**: `http://localhost:3000/book/confirmation/[APPOINTMENT_ID]`
   - View booking details
   - Add to calendar
   - Success!

6. **Dashboard**: `http://localhost:3000/dashboard`
   - View all appointments
   - See stats
   - Manage bookings

## File Structure Overview

```
apps/web/
├── app/                    # Next.js 14 app directory
│   ├── book/              # Public booking pages
│   ├── dashboard/         # Provider dashboard
│   ├── layout.tsx         # Root layout
│   ├── page.tsx           # Home page
│   └── globals.css        # Global styles
│
├── components/
│   ├── booking/           # Booking-specific components
│   └── ui/                # Reusable UI components
│
├── lib/
│   ├── api.ts             # API client (USE THIS)
│   └── utils.ts           # Helper functions
│
└── types/
    └── index.ts           # TypeScript types
```

## Key Components

### UI Components (components/ui/)
- `Button` - Styled button with variants
- `Card` - Container with header/content/footer
- `Input` - Text input field
- `Label` - Form label
- `Select` - Dropdown select
- `Textarea` - Multi-line text input
- `Separator` - Horizontal divider

### Booking Components (components/booking/)
- `ServiceCard` - Displays service info with booking button
- `CalendarPicker` - Date selection with availability
- `TimeSlotGrid` - Time slot buttons grouped by period
- `BookingForm` - Customer information form
- `BookingSummary` - Booking details sidebar

## API Functions

Import from `/lib/api.ts`:

```typescript
import { api } from '@/lib/api';

// Get provider
const provider = await api.providers.get(providerId);

// Get services
const services = await api.providers.getServices(providerId);

// Get available slots
const slots = await api.availability.getSlots({
  providerId,
  serviceId,
  startDate: '2024-01-01',
  endDate: '2024-01-31',
});

// Create booking
const appointment = await api.bookings.create({
  providerId,
  serviceId,
  startTime: '2024-01-15T10:00:00Z',
  endTime: '2024-01-15T11:00:00Z',
  clientName: 'John Doe',
  clientEmail: 'john@example.com',
});

// Get booking
const booking = await api.bookings.get(appointmentId);

// Dashboard stats
const stats = await api.dashboard.getStats();
```

## Styling

### Color Customization
Edit `app/globals.css` to change the color scheme:
```css
:root {
  --primary: 262 83% 58%;  /* Purple */
  /* Add more colors */
}
```

### Tailwind Classes
Common patterns used:
- `bg-primary` - Primary background color
- `text-primary-foreground` - Text on primary background
- `border` - Border with theme color
- `rounded-lg` - Large border radius
- `shadow-md` - Medium shadow

## Common Tasks

### Adding a New Page
1. Create file in `app/` directory
2. Export default React component
3. Use client components with `'use client'` directive

### Adding a New Component
1. Create file in `components/` directory
2. Import UI components from `@/components/ui`
3. Use utilities from `@/lib/utils`

### Calling the API
1. Import `api` from `@/lib/api`
2. Use async/await with try/catch
3. Handle errors with `getErrorMessage()`

## Troubleshooting

### API Connection Issues
- Check `NEXT_PUBLIC_API_URL` in `.env.local`
- Verify API is running at the URL
- Check browser console for CORS errors

### TypeScript Errors
- Run `npm run type-check` to see all errors
- Make sure all imports use `@/` prefix
- Check that types match API responses

### Styling Issues
- Verify Tailwind is configured correctly
- Check that `globals.css` is imported in `layout.tsx`
- Use browser DevTools to inspect classes

### Build Errors
```bash
# Clear cache and rebuild
rm -rf .next
npm run build
```

## Next Steps

1. Test the booking flow with real API data
2. Customize the color scheme and branding
3. Add authentication for the dashboard
4. Integrate Stripe for payments
5. Set up email notifications
6. Deploy to production

## Resources

- [Next.js 14 Docs](https://nextjs.org/docs)
- [Tailwind CSS](https://tailwindcss.com/docs)
- [Radix UI](https://www.radix-ui.com/)
- [React Hook Form](https://react-hook-form.com/)
- [date-fns](https://date-fns.org/)

## Support

For issues or questions:
1. Check the README.md
2. Review the API documentation
3. Inspect browser console for errors
4. Check Network tab for failed requests
