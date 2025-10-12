'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2 } from 'lucide-react';

const bookingFormSchema = z.object({
  clientName: z.string().min(2, 'Name must be at least 2 characters'),
  clientEmail: z.string().email('Please enter a valid email address'),
  clientPhone: z.string().optional(),
  notes: z.string().optional(),
});

export type BookingFormData = z.infer<typeof bookingFormSchema>;

interface BookingFormProps {
  onSubmit: (data: BookingFormData) => Promise<void>;
  isLoading?: boolean;
  requiresPayment?: boolean;
}

export function BookingForm({
  onSubmit,
  isLoading = false,
  requiresPayment = false,
}: BookingFormProps) {
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<BookingFormData>({
    resolver: zodResolver(bookingFormSchema),
  });

  const handleFormSubmit = async (data: BookingFormData) => {
    try {
      setSubmitError(null);
      await onSubmit(data);
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : 'Failed to create booking',
      );
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Your Information</CardTitle>
        <CardDescription>
          Please provide your contact details to complete the booking
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-4">
          {/* Name */}
          <div className="space-y-2">
            <Label htmlFor="clientName">
              Full Name <span className="text-destructive">*</span>
            </Label>
            <Input
              id="clientName"
              placeholder="John Doe"
              {...register('clientName')}
              disabled={isLoading}
              className={errors.clientName ? 'border-destructive' : ''}
            />
            {errors.clientName && (
              <p className="text-sm text-destructive">
                {errors.clientName.message}
              </p>
            )}
          </div>

          {/* Email */}
          <div className="space-y-2">
            <Label htmlFor="clientEmail">
              Email <span className="text-destructive">*</span>
            </Label>
            <Input
              id="clientEmail"
              type="email"
              placeholder="john@example.com"
              {...register('clientEmail')}
              disabled={isLoading}
              className={errors.clientEmail ? 'border-destructive' : ''}
            />
            {errors.clientEmail && (
              <p className="text-sm text-destructive">
                {errors.clientEmail.message}
              </p>
            )}
          </div>

          {/* Phone */}
          <div className="space-y-2">
            <Label htmlFor="clientPhone">Phone Number (Optional)</Label>
            <Input
              id="clientPhone"
              type="tel"
              placeholder="+1 (555) 123-4567"
              {...register('clientPhone')}
              disabled={isLoading}
            />
            {errors.clientPhone && (
              <p className="text-sm text-destructive">
                {errors.clientPhone.message}
              </p>
            )}
          </div>

          {/* Notes */}
          <div className="space-y-2">
            <Label htmlFor="notes">Additional Notes (Optional)</Label>
            <Textarea
              id="notes"
              placeholder="Any special requests or information we should know..."
              rows={4}
              {...register('notes')}
              disabled={isLoading}
            />
            {errors.notes && (
              <p className="text-sm text-destructive">{errors.notes.message}</p>
            )}
          </div>

          {/* Error message */}
          {submitError && (
            <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20">
              <p className="text-sm text-destructive">{submitError}</p>
            </div>
          )}

          {/* Submit button */}
          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={isLoading}
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Processing...
              </>
            ) : requiresPayment ? (
              'Continue to Payment'
            ) : (
              'Confirm Booking'
            )}
          </Button>

          {requiresPayment && (
            <p className="text-xs text-center text-muted-foreground">
              You will be taken to a secure payment page
            </p>
          )}
        </form>
      </CardContent>
    </Card>
  );
}
