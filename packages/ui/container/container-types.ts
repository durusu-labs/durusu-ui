import { Size } from '@durusu/ui/common';

/** Possible paddings on one axis; `auto` scales with the container's room. */
export type ContainerPadding = 'none' | 'small' | 'medium' | 'large' | 'auto';

/** Possible values of the `durusuContainer` attribute: a size, or empty for the configured one. */
export type ContainerSizeAttribute = Size | '' | null | undefined;
