import { Icon } from '../components/Icon';

const ICON = './namespace/icons/base/starter.svg';

export const ICON_TYPECHECK_FIXTURES = {
    defaultIcon: <Icon name={ICON} />,
    sizedIcon: <Icon name={ICON} size={16} tone="success" />,
    accessibleIcon: <Icon name={ICON} ariaLabel="Favorite" />,
    // @ts-expect-error Icon sizes come only from the public foundation scale.
    arbitrarySize: <Icon name={ICON} size={18} />,
};
