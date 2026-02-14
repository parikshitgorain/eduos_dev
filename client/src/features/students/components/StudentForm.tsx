/**
 * StudentForm component
 * Form for creating/editing students with React Hook Form + Zod validation
 */

import { useState, type FC } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { FormField } from '@/shared/components/molecules/FormField';
import { Input } from '@/shared/components/atoms/Input';
import { Select } from '@/shared/components/atoms/Select';
import { Button } from '@/shared/components/atoms/Button';
import { studentFormSchema, type StudentFormValues } from '../schemas/studentSchema';
import type { Student } from '../types/student.types';

interface StudentFormProps {
  student?: Student;
  onSubmit: (data: StudentFormValues) => void;
  onCancel: () => void;
  isSubmitting?: boolean;
}

export const StudentForm: FC<StudentFormProps> = ({
  student,
  onSubmit,
  onCancel,
  isSubmitting = false,
}) => {
  const [photoPreview, setPhotoPreview] = useState<string | undefined>(student?.photoUrl);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<StudentFormValues>({
    resolver: zodResolver(studentFormSchema),
    defaultValues: student
      ? {
          firstName: student.firstName,
          lastName: student.lastName,
          email: student.email,
          phone: student.phone || '',
          dateOfBirth: student.dateOfBirth,
          gender: student.gender,
          batchId: student.batchId,
          address: student.address,
        }
      : undefined,
  });

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setPhotoPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      {/* Photo Upload */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Student Photo
        </label>
        <div className="flex items-center gap-4">
          {photoPreview && (
            <img
              src={photoPreview}
              alt="Student preview"
              className="w-20 h-20 rounded-full object-cover"
            />
          )}
          <input
            type="file"
            accept="image/jpeg,image/png"
            onChange={handlePhotoChange}
            className="text-sm text-gray-600"
          />
        </div>
      </div>

      {/* Personal Information */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <FormField
          label="First Name"
          error={errors.firstName?.message}
          required
          htmlFor="firstName"
        >
          <Input
            id="firstName"
            {...register('firstName')}
            error={!!errors.firstName}
            aria-invalid={!!errors.firstName}
            aria-describedby={errors.firstName ? 'firstName-error' : undefined}
          />
        </FormField>

        <FormField
          label="Last Name"
          error={errors.lastName?.message}
          required
          htmlFor="lastName"
        >
          <Input
            id="lastName"
            {...register('lastName')}
            error={!!errors.lastName}
            aria-invalid={!!errors.lastName}
            aria-describedby={errors.lastName ? 'lastName-error' : undefined}
          />
        </FormField>
      </div>

      {/* Contact Information */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <FormField
          label="Email"
          error={errors.email?.message}
          required
          htmlFor="email"
        >
          <Input
            id="email"
            type="email"
            {...register('email')}
            error={!!errors.email}
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? 'email-error' : undefined}
          />
        </FormField>

        <FormField
          label="Phone"
          error={errors.phone?.message}
          hint="10-digit Indian phone number"
          htmlFor="phone"
        >
          <Input
            id="phone"
            type="tel"
            {...register('phone')}
            error={!!errors.phone}
            aria-invalid={!!errors.phone}
            aria-describedby={errors.phone ? 'phone-error' : undefined}
          />
        </FormField>
      </div>

      {/* Personal Details */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <FormField
          label="Date of Birth"
          error={errors.dateOfBirth?.message}
          required
          htmlFor="dateOfBirth"
        >
          <Input
            id="dateOfBirth"
            type="date"
            {...register('dateOfBirth')}
            error={!!errors.dateOfBirth}
            aria-invalid={!!errors.dateOfBirth}
            aria-describedby={errors.dateOfBirth ? 'dateOfBirth-error' : undefined}
          />
        </FormField>

        <FormField
          label="Gender"
          error={errors.gender?.message}
          required
          htmlFor="gender"
        >
          <Select
            id="gender"
            {...register('gender')}
            error={!!errors.gender}
            aria-invalid={!!errors.gender}
            aria-describedby={errors.gender ? 'gender-error' : undefined}
            placeholder="Select Gender"
            options={[
              { value: 'male', label: 'Male' },
              { value: 'female', label: 'Female' },
              { value: 'other', label: 'Other' },
            ]}
          />
        </FormField>
      </div>

      {/* Batch */}
      <FormField
        label="Batch"
        error={errors.batchId?.message}
        required
        htmlFor="batchId"
      >
        <Select
          id="batchId"
          {...register('batchId')}
          error={!!errors.batchId}
          aria-invalid={!!errors.batchId}
          aria-describedby={errors.batchId ? 'batchId-error' : undefined}
          placeholder="Select Batch"
          options={[
            { value: 'batch-123', label: 'Batch 2024-A' },
            { value: 'batch-456', label: 'Batch 2024-B' },
            { value: 'batch-789', label: 'Batch 2024-C' },
          ]}
        />
      </FormField>

      {/* Address (Optional) */}
      <div className="border-t pt-4">
        <h3 className="text-lg font-medium text-gray-900 mb-4">Address (Optional)</h3>
        
        <div className="space-y-4">
          <FormField
            label="Street"
            error={errors.address?.street?.message}
            htmlFor="address.street"
          >
            <Input
              id="address.street"
              {...register('address.street')}
              error={!!errors.address?.street}
            />
          </FormField>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
              label="City"
              error={errors.address?.city?.message}
              htmlFor="address.city"
            >
              <Input
                id="address.city"
                {...register('address.city')}
                error={!!errors.address?.city}
              />
            </FormField>

            <FormField
              label="State"
              error={errors.address?.state?.message}
              htmlFor="address.state"
            >
              <Input
                id="address.state"
                {...register('address.state')}
                error={!!errors.address?.state}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
              label="PIN Code"
              error={errors.address?.postalCode?.message}
              hint="6-digit PIN code"
              htmlFor="address.postalCode"
            >
              <Input
                id="address.postalCode"
                {...register('address.postalCode')}
                error={!!errors.address?.postalCode}
              />
            </FormField>

            <FormField
              label="Country"
              error={errors.address?.country?.message}
              htmlFor="address.country"
            >
              <Input
                id="address.country"
                {...register('address.country')}
                error={!!errors.address?.country}
              />
            </FormField>
          </div>
        </div>
      </div>

      {/* Form Actions */}
      <div className="flex justify-end gap-3 pt-4 border-t">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isSubmitting}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          variant="primary"
          disabled={isSubmitting}
          loading={isSubmitting}
        >
          {student ? 'Update Student' : 'Create Student'}
        </Button>
      </div>
    </form>
  );
};
