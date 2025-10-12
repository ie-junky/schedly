# Schedly - Complete User Flow

## Public Booking Journey

```
┌─────────────────────────────────────────────────────────────────────┐
│                         STEP 1: HOME PAGE                           │
│                      http://localhost:3000/                         │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  ┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓  │
│  ┃                        Schedly                                 ┃  │
│  ┃       Online booking made simple. Schedule appointments        ┃  │
│  ┃                                                                ┃  │
│  ┃    [Go to Dashboard]     [Learn More]                         ┃  │
│  ┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛  │
│                                                                     │
│  Features:                                                          │
│  • Smart Scheduling  • 24/7 Booking  • Secure Payments            │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
                                  ↓
                    User clicks provider's booking link
                                  ↓
┌─────────────────────────────────────────────────────────────────────┐
│                   STEP 2: SERVICE SELECTION                         │
│              http://localhost:3000/book/[providerId]               │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  ┌─────────────────────────────────────────────────────────────┐  │
│  │ 👤 John Doe Business                                         │  │
│  │    Professional service provider                             │  │
│  │    📧 john@example.com  🌍 Website  📍 America/New_York     │  │
│  └─────────────────────────────────────────────────────────────┘  │
│                                                                     │
│  Available Services:                                                │
│                                                                     │
│  ┌────────────────────┐  ┌────────────────────┐                   │
│  │ 30-Min Consultation│  │ 60-Min Deep Dive   │                   │
│  │ 30 minutes         │  │ 60 minutes         │                   │
│  │ $50.00             │  │ $100.00            │                   │
│  │ [Book Now]         │  │ [Book Now]         │                   │
│  └────────────────────┘  └────────────────────┘                   │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
                                  ↓
                      User clicks "Book Now" on a service
                                  ↓
┌─────────────────────────────────────────────────────────────────────┐
│                   STEP 3: TIME SLOT SELECTION                       │
│       http://localhost:3000/book/[providerId]/[serviceId]         │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  [← Back]                                                           │
│  30-Min Consultation                                                │
│  Select a date and time for your appointment                       │
│                                                                     │
│  ┌──────────────────────────────────┐  ┌─────────────────────┐   │
│  │ 📅 Select a Date                 │  │ Booking Summary     │   │
│  │                                  │  │ ─────────────────── │   │
│  │  Sun Mon Tue Wed Thu Fri Sat     │  │ John Doe Business   │   │
│  │   14  15  16  17  18  19  20     │  │ 30-Min Consultation │   │
│  │   21 [22] 23  24  25  26  27     │  │                     │   │
│  │                                  │  │ 📅 Monday, Jan 22   │   │
│  └──────────────────────────────────┘  │ 🕐 10:00 AM         │   │
│                                        │ ⏱  30 min           │   │
│  Available Times for Monday, Jan 22   │ 💰 $50.00           │   │
│                                        │                     │   │
│  Morning                               │                     │   │
│  [9:00 AM] [9:30 AM] [10:00 AM]       │                     │   │
│  [10:30 AM] [11:00 AM] [11:30 AM]     │                     │   │
│                                        │ [Continue]          │   │
│  Afternoon                             └─────────────────────┘   │
│  [1:00 PM] [1:30 PM] [2:00 PM]                                   │
│                                                                   │
└─────────────────────────────────────────────────────────────────────┘
                                  ↓
                      User selects time and clicks "Continue"
                                  ↓
┌─────────────────────────────────────────────────────────────────────┐
│                   STEP 4: BOOKING FORM                              │
│   http://localhost:3000/book/[providerId]/[serviceId]/confirm     │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  [← Back]                                                           │
│  Complete Your Booking                                              │
│  Please provide your information to confirm the appointment         │
│                                                                     │
│  ┌──────────────────────────────────┐  ┌─────────────────────┐   │
│  │ Your Information                 │  │ Booking Summary     │   │
│  │ ──────────────────────────────── │  │ ─────────────────── │   │
│  │                                  │  │ John Doe Business   │   │
│  │ Full Name *                      │  │ 30-Min Consultation │   │
│  │ [                              ] │  │                     │   │
│  │                                  │  │ 📅 Monday, Jan 22   │   │
│  │ Email *                          │  │ 🕐 10:00 AM         │   │
│  │ [                              ] │  │ ⏱  30 min           │   │
│  │                                  │  │ 💰 $50.00           │   │
│  │ Phone Number (Optional)          │  └─────────────────────┘   │
│  │ [                              ] │                             │
│  │                                  │                             │
│  │ Additional Notes (Optional)      │                             │
│  │ [                              ] │                             │
│  │ [                              ] │                             │
│  │                                  │                             │
│  │ [Confirm Booking]                │                             │
│  └──────────────────────────────────┘                             │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
                                  ↓
                      User fills form and clicks "Confirm Booking"
                                  ↓
                          Booking created via API
                                  ↓
┌─────────────────────────────────────────────────────────────────────┐
│                   STEP 5: CONFIRMATION                              │
│       http://localhost:3000/book/confirmation/[appointmentId]      │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│                          ✓                                          │
│                  Booking Confirmed!                                 │
│       Your appointment has been successfully scheduled              │
│                                                                     │
│  ┌─────────────────────────────────────────────────────────────┐  │
│  │ Appointment Details                                          │  │
│  │ Confirmation #A1B2C3D4                                       │  │
│  │ ──────────────────────────────────────────────────────────── │  │
│  │ 📄 30-Min Consultation                                       │  │
│  │ 👤 John Doe Business                                         │  │
│  │ 📅 Monday, January 22, 2024 at 10:00 AM                     │  │
│  │ ⏱  30 min                                                    │  │
│  │ 📍 America/New_York                                          │  │
│  │ 💰 $50.00                                                    │  │
│  └─────────────────────────────────────────────────────────────┘  │
│                                                                     │
│  ┌─────────────────────────────────────────────────────────────┐  │
│  │ Your Information                                             │  │
│  │ ──────────────────────────────────────────────────────────── │  │
│  │ 👤 Jane Smith                                                │  │
│  │ 📧 jane@example.com                                          │  │
│  │ 📱 +1 (555) 123-4567                                         │  │
│  └─────────────────────────────────────────────────────────────┘  │
│                                                                     │
│  What's Next?                                                       │
│  ✉️  A confirmation email has been sent to jane@example.com       │
│  📅 Add this appointment to your calendar so you don't forget      │
│  ⏰ Please arrive on time or join the meeting at scheduled time    │
│                                                                     │
│  [📅 Add to Calendar]  [Book Another Appointment]                 │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

## Provider Dashboard Journey

```
┌─────────────────────────────────────────────────────────────────────┐
│                      PROVIDER DASHBOARD                             │
│                http://localhost:3000/dashboard                      │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  Dashboard                                                          │
│  Manage your appointments and view your schedule                    │
│                                                                     │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌──────────┐ │
│  │ Today's      │ │ Upcoming     │ │ Total        │ │ Pending  │ │
│  │ Appointments │ │              │ │ Revenue      │ │ Bookings │ │
│  │      3       │ │      12      │ │   $1,250     │ │    2     │ │
│  └──────────────┘ └──────────────┘ └──────────────┘ └──────────┘ │
│                                                                     │
│  ┌─────────────────────────────────────────────────────────────┐  │
│  │ Upcoming Appointments                                        │  │
│  │ Next 7 days of scheduled appointments                        │  │
│  │ ──────────────────────────────────────────────────────────── │  │
│  │                                                              │  │
│  │ Monday, January 22, 2024                                     │  │
│  │ ┌──────────────────────────────────────────────────────┐    │  │
│  │ │ 10:00 AM  30-Min Consultation  [confirmed]           │    │  │
│  │ │           Jane Smith • jane@example.com              │    │  │
│  │ │                                        $50.00 [Cancel]│    │  │
│  │ └──────────────────────────────────────────────────────┘    │  │
│  │                                                              │  │
│  │ ┌──────────────────────────────────────────────────────┐    │  │
│  │ │ 2:00 PM   60-Min Deep Dive     [pending]             │    │  │
│  │ │           Bob Johnson • bob@example.com              │    │  │
│  │ │                                       $100.00 [Cancel]│    │  │
│  │ └──────────────────────────────────────────────────────┘    │  │
│  │                                                              │  │
│  │ Tuesday, January 23, 2024                                    │  │
│  │ ┌──────────────────────────────────────────────────────┐    │  │
│  │ │ 9:00 AM   30-Min Consultation  [confirmed]           │    │  │
│  │ │           Alice Brown • alice@example.com            │    │  │
│  │ │                                        $50.00 [Cancel]│    │  │
│  │ └──────────────────────────────────────────────────────┘    │  │
│  └─────────────────────────────────────────────────────────────┘  │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

## Mobile Experience

```
┌────────────────────┐
│  ☰  Schedly        │
├────────────────────┤
│                    │
│  👤                │
│  John Doe Business │
│  Professional...   │
│                    │
│ Available Services │
│                    │
│ ┌────────────────┐ │
│ │ 30-Min Consult │ │
│ │ 30 min         │ │
│ │ $50.00         │ │
│ │ [Book Now]     │ │
│ └────────────────┘ │
│                    │
│ ┌────────────────┐ │
│ │ 60-Min Deep    │ │
│ │ 60 min         │ │
│ │ $100.00        │ │
│ │ [Book Now]     │ │
│ └────────────────┘ │
│                    │
└────────────────────┘
```

## State Management Flow

```
Session Storage
├─ selectedSlot: TimeSlot
│  └─ Used between time selection → booking form
│
URL Parameters
├─ providerId: string
├─ serviceId: string
└─ appointmentId: string

Component State
├─ Loading states (isLoading, isSlotsLoading)
├─ Error states (error)
├─ Selected date (selectedDate)
├─ Selected slot (selectedSlot)
└─ Form data (via React Hook Form)
```

## API Call Sequence

### Public Booking Flow
```
1. Load Service Selection Page
   GET /api/providers/:providerId
   GET /api/providers/:providerId/services

2. Load Time Selection Page
   GET /api/providers/:providerId
   GET /api/services/:serviceId
   GET /api/availability/:providerId?serviceId=...&startDate=...&endDate=...

3. Submit Booking Form
   POST /api/bookings

4. Load Confirmation Page
   GET /api/bookings/:id
```

### Dashboard Flow
```
1. Load Dashboard
   GET /api/dashboard/stats
   GET /api/dashboard/appointments?startDate=...&endDate=...

2. Cancel Appointment
   POST /api/bookings/:id/cancel
```

## Error Handling Flow

```
API Error
    ↓
Caught by axios interceptor
    ↓
Converted to ApiError type
    ↓
Rejected Promise
    ↓
Component catch block
    ↓
Display error message to user
    ↓
User can retry or go back
```

## Success Indicators

Throughout the flow, users see:
- ✅ Visual feedback (selected states, hover effects)
- ✅ Progress indication (step by step)
- ✅ Clear CTAs ("Book Now", "Continue", "Confirm")
- ✅ Loading states (spinners, skeleton loaders)
- ✅ Success confirmations (checkmarks, success messages)
- ✅ Error messages (friendly, actionable)

## Responsive Breakpoints

```
Mobile:     < 640px   (1 column, stacked layout)
Tablet:     640-1024px (2 columns where applicable)
Desktop:    > 1024px  (3 columns, full layout)
```

## Performance Optimizations

- Code splitting (automatic with Next.js)
- Image optimization (Next.js Image component ready)
- Lazy loading (components loaded on demand)
- Memoization (useMemo for expensive calculations)
- Debouncing (can be added for search/filter)
