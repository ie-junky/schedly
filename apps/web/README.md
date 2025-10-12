# Schedly Web - Booking Interface

A complete, user-friendly web booking interface similar to Acuity Scheduling, built with Next.js 14, TypeScript, and Tailwind CSS.

## Features

- **Public Booking Flow**: Beautiful, intuitive booking pages for clients
- **Provider Dashboard**: Manage appointments and view schedule
- **Real-time Availability**: Fetch available time slots from the API
- **Responsive Design**: Works seamlessly on desktop, tablet, and mobile
- **Modern UI**: Clean, professional design with Tailwind CSS
- **Type-safe**: Full TypeScript support throughout

## Project Structure

```
apps/web/
├── app/
│   ├── book/
│   │   └── [providerId]/
│   │       ├── page.tsx                    # Service selection page
│   │       └── [serviceId]/
│   │           ├── page.tsx                # Time slot selection
│   │           └── confirm/
│   │               └── page.tsx            # Booking form
│   ├── book/confirmation/[appointmentId]/
│   │   └── page.tsx                        # Success page
│   ├── dashboard/
│   │   └── page.tsx                        # Provider dashboard
│   ├── layout.tsx                          # Root layout
│   ├── page.tsx                            # Home page
│   └── globals.css                         # Global styles
│
├── components/
│   ├── booking/
│   │   ├── ServiceCard.tsx                 # Service display card
│   │   ├── CalendarPicker.tsx              # Date selection
│   │   ├── TimeSlotGrid.tsx                # Time slot buttons
│   │   ├── BookingForm.tsx                 # Customer info form
│   │   └── BookingSummary.tsx              # Order summary
│   └── ui/
│       ├── button.tsx                      # Button component
│       ├── card.tsx                        # Card component
│       ├── input.tsx                       # Input component
│       ├── label.tsx                       # Label component
│       ├── select.tsx                      # Select component
│       ├── separator.tsx                   # Separator component
│       └── textarea.tsx                    # Textarea component
│
├── lib/
│   ├── api.ts                              # API client functions
│   ├── api-client.ts                       # Legacy API client (Supabase)
│   └── utils.ts                            # Utility functions
│
└── types/
    └── index.ts                            # TypeScript type definitions
```

## Getting Started

### Prerequisites

- Node.js 18+
- npm or yarn
- The Schedly API running at `https://schedly-api.whitelake.workers.dev`

### Installation

1. Install dependencies:
```bash
npm install
```

2. Create a `.env.local` file:
```bash
cp .env.local.example .env.local
```

3. Update the `.env.local` file with your configuration:
```env
NEXT_PUBLIC_API_URL=https://schedly-api.whitelake.workers.dev
```

### Development

Run the development server:
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to view the app.

### Build

Build for production:
```bash
npm run build
```

Start the production server:
```bash
npm start
```

## User Flows

### Public Booking Flow

1. **Service Selection** (`/book/[providerId]`)
   - User visits provider's booking page
   - Sees provider info and available services
   - Clicks "Book Now" on a service

2. **Time Selection** (`/book/[providerId]/[serviceId]`)
   - User selects a date from calendar
   - Picks an available time slot
   - Reviews booking summary
   - Clicks "Continue"

3. **Booking Form** (`/book/[providerId]/[serviceId]/confirm`)
   - User enters name, email, phone
   - Adds optional notes
   - Reviews final details
   - Clicks "Confirm Booking"

4. **Confirmation** (`/book/confirmation/[appointmentId]`)
   - User sees success message
   - Can add to calendar
   - Receives confirmation email

### Provider Dashboard Flow

1. **Dashboard** (`/dashboard`)
   - View upcoming appointments
   - See quick stats (today's appointments, revenue, etc.)
   - Manage bookings (cancel, view details)

## API Integration

The app connects to the Schedly API with these key endpoints:

### Public Endpoints (No Auth)
- `GET /api/providers/:id` - Get provider details
- `GET /api/providers/:id/services` - Get provider's services
- `GET /api/services/:id` - Get service details
- `GET /api/availability/:providerId` - Get available time slots
- `POST /api/bookings` - Create a new booking
- `GET /api/bookings/:id` - Get booking details

### Protected Endpoints (Auth Required)
- `GET /api/dashboard/stats` - Get dashboard statistics
- `GET /api/dashboard/appointments` - Get appointments
- `POST /api/bookings/:id/cancel` - Cancel a booking

## Styling

The app uses:
- **Tailwind CSS** for utility-first styling
- **shadcn/ui** component patterns
- **Radix UI** for accessible components
- **Lucide Icons** for icons
- **Custom color palette** based on Acuity Scheduling

### Color Scheme
- Primary: Purple (#8B5CF6) - Main brand color
- Background: White/Off-white
- Accents: Blues and grays
- Status colors: Green (success), Red (error), Yellow (warning)

## Key Features

### 1. Smart Calendar Picker
- Shows only available dates
- Visual indicators for today and selected date
- Mobile-responsive grid layout
- Integrates with react-day-picker

### 2. Time Slot Grid
- Groups slots by time of day (Morning, Afternoon, Evening)
- Visual feedback for selection
- Disabled state for unavailable slots
- Responsive grid layout

### 3. Booking Form
- React Hook Form for validation
- Zod schema validation
- Real-time error feedback
- Accessible form controls

### 4. Booking Summary
- Shows all booking details
- Calculates pricing
- Displays timezone
- Provider information

### 5. Dashboard
- Real-time appointment list
- Quick stats cards
- Cancel appointment functionality
- Grouped by date view

## Browser Support

- Chrome (latest)
- Firefox (latest)
- Safari (latest)
- Edge (latest)

## Performance

- Server-side rendering with Next.js 14
- Optimized images and assets
- Code splitting
- Fast page loads

## Accessibility

- ARIA labels and roles
- Keyboard navigation
- Screen reader support
- High contrast text
- Focus indicators

## Future Enhancements

- [ ] Authentication integration (Supabase)
- [ ] Stripe payment flow
- [ ] Email notifications
- [ ] SMS reminders
- [ ] Multi-language support
- [ ] Dark mode
- [ ] Calendar sync (Google, Outlook)
- [ ] Recurring appointments
- [ ] Provider settings page
- [ ] Analytics dashboard

## Contributing

This is part of the Schedly monorepo. See the main README for contribution guidelines.

## License

Proprietary - All rights reserved
