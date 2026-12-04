// SPDX-License-Identifier: AGPL-3.0-only
// Confirms a manual observation: date, optional location (with its precision) and notes.
import { type Location, NOTES_MAX_LENGTH, type TaxonSummary } from '@dexterite/domain';
import { CalendarDays, LocateFixed, MapPin, Plus, X } from 'lucide-react';
import { lazy, type SyntheticEvent, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Form,
  Input,
  Label,
  TextField as AriaTextField,
  ToggleButton,
  ToggleButtonGroup,
} from 'react-aria-components';
import { useCreateObservation, usePlaceName } from '../../api/hooks.ts';
import { errorMessage, fieldErrors } from '../../lib/errors.ts';
import { fromLocalInput, toLocalInput } from '../../lib/format.ts';
import { Button, IconButton } from '../../ui/Button.tsx';
import { TextField } from '../../ui/Field.tsx';
import { GroupTile } from '../../ui/GroupIcon.tsx';
import { Sheet } from '../../ui/Sheet.tsx';
import { TaxonName, taxonTitle } from '../../ui/TaxonName.tsx';
import { useToast } from '../../ui/Toast.tsx';
import { canShowMap } from '../map/mapStyle.ts';

const LocationPicker = lazy(() => import('./LocationPicker.tsx'));

/** Precision choices, in metres. */
export const PRECISIONS = [10, 100, 1000] as const;
export type Precision = (typeof PRECISIONS)[number];

/** The smallest choice that covers an accuracy from the browser. */
export function precisionFor(accuracy: number): Precision {
  return PRECISIONS.find((p) => accuracy <= p) ?? 1000;
}

type Locating = 'idle' | 'pending' | 'denied';

function PlaceLine({ location, precision }: { location: Location; precision: Precision }) {
  const { t } = useTranslation();
  const place = usePlaceName(location);
  const coordinates = `${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`;
  return (
    <p className="checkoff__place">
      <MapPin aria-hidden size={14} />
      <span>
        {place.data ?? coordinates}
        {' · '}
        {t('checkOff.precisionValue', { precision: t(`checkOff.precisions.${String(precision)}`) })}
      </span>
    </p>
  );
}

function CheckOffForm({ taxon, close }: { taxon: TaxonSummary; close: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const create = useCreateObservation();
  const [observedAt, setObservedAt] = useState(() => toLocalInput(new Date()));
  const [location, setLocation] = useState<Location | null>(null);
  const [precision, setPrecision] = useState<Precision>(100);
  const [locating, setLocating] = useState<Locating>('idle');
  const [notes, setNotes] = useState('');
  const [showMap] = useState(canShowMap);

  const locate = () => {
    if (!('geolocation' in navigator)) {
      setLocating('denied');
      return;
    }
    setLocating('pending');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocation({ latitude: coords.latitude, longitude: coords.longitude });
        setPrecision(precisionFor(coords.accuracy));
        setLocating('idle');
      },
      () => {
        setLocating('denied');
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  };

  const onSubmit = (event: SyntheticEvent) => {
    event.preventDefault();
    const at = fromLocalInput(observedAt);
    if (at === null) return;
    create.mutate(
      {
        taxonId: taxon.id,
        observedAt: at,
        ...(location ? { location, locationPrecision: precision } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      },
      {
        onSuccess: () => {
          toast(t('checkOff.done', { name: taxonTitle(taxon) }));
          close();
        },
      },
    );
  };

  const dateErrors = fieldErrors(t, create.error, '/observedAt', 'checkOff.errors');
  const taxonErrors = fieldErrors(t, create.error, '/taxonId', 'checkOff.errors');
  const formError =
    create.error && dateErrors.length === 0
      ? (taxonErrors[0] ?? errorMessage(t, create.error, 'checkOff.errors'))
      : null;

  return (
    <Form className="form checkoff" onSubmit={onSubmit}>
      {formError !== null && (
        <p className="form-error" role="alert">
          {formError}
        </p>
      )}
      <AriaTextField
        className="field"
        type="datetime-local"
        isRequired
        value={observedAt}
        onChange={setObservedAt}
        isInvalid={dateErrors.length > 0}
      >
        <Label className="field__label">{t('checkOff.observedAt')}</Label>
        <span className="field__box">
          <CalendarDays aria-hidden size={16} />
          <Input className="field__input field__input--bare" />
        </span>
        {dateErrors.length > 0 && <span className="field__error">{dateErrors.join(' ')}</span>}
      </AriaTextField>

      <div className="field">
        <span className="field__label" id="checkoff-where">
          {t('checkOff.location')}
        </span>
        {showMap && (
          <div className="checkoff__map">
            <Suspense fallback={null}>
              <LocationPicker
                value={location}
                onChange={setLocation}
                label={t('checkOff.mapLabel')}
              />
            </Suspense>
          </div>
        )}
        <div className="checkoff__where">
          <Button
            variant="secondary"
            size="sm"
            icon={LocateFixed}
            onPress={locate}
            isPending={locating === 'pending'}
          >
            {locating === 'pending' ? t('checkOff.locating') : t('checkOff.useMyLocation')}
          </Button>
          <ToggleButtonGroup
            className="chips checkoff__precision"
            aria-label={t('checkOff.precision')}
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={[String(precision)]}
            onSelectionChange={(keys) => {
              const [key] = [...keys];
              if (key !== undefined) setPrecision(Number(key) as Precision);
            }}
          >
            {PRECISIONS.map((p) => (
              <ToggleButton key={p} id={String(p)} className="chip">
                {t(`checkOff.precisions.${String(p)}`)}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        </div>
        {locating === 'denied' && <p className="faint">{t('checkOff.locationDenied')}</p>}
        {location ? (
          <div className="checkoff__place-row">
            <PlaceLine location={location} precision={precision} />
            <IconButton
              icon={X}
              label={t('checkOff.clearLocation')}
              onPress={() => {
                setLocation(null);
              }}
            />
          </div>
        ) : (
          <p className="checkoff__place checkoff__place--empty">
            <MapPin aria-hidden size={14} />
            {showMap ? t('checkOff.noLocationMap') : t('checkOff.noLocation')}
          </p>
        )}
      </div>

      <TextField
        label={t('checkOff.notes')}
        placeholder={t('common.optional')}
        multiline
        value={notes}
        onChange={setNotes}
        maxLength={NOTES_MAX_LENGTH}
      />
      <Button type="submit" icon={Plus} wide isPending={create.isPending}>
        {t('checkOff.submit')}
      </Button>
    </Form>
  );
}

export function CheckOffSheet({
  taxon,
  onClose,
}: {
  taxon: TaxonSummary | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet
      isOpen={taxon !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={taxon ? t('checkOff.title', { name: taxonTitle(taxon) }) : ''}
      header={
        taxon ? (
          <div className="checkoff__taxon">
            <GroupTile group={taxon.displayGroup} size={56} iconSize={28} />
            <TaxonName taxon={taxon} className="checkoff__name" />
          </div>
        ) : undefined
      }
    >
      {(close) => (taxon ? <CheckOffForm taxon={taxon} close={close} /> : null)}
    </Sheet>
  );
}
