import { useMessages } from "../i18n/useMessages";
import { Icon } from "./Icon";

interface NewCardButtonProps {
    lookup: string;
    /** The display name of the table the card is for. */
    table: string;
    /** True when the card can only stand for an existing record: then there is something to choose and nothing new. */
    onlyExisting: boolean;
    onClick: () => void;
}

/** Adds the card a lookup needs and links it. */
export function NewCardButton({ lookup, table, onlyExisting, onClick }: NewCardButtonProps) {
    const m = useMessages().columnList;
    return (
        <button type="button" className="chip new" aria-label={(onlyExisting ? m.linkToExisting : m.linkToNewCard)(lookup, table)} onClick={onClick}>
            {!onlyExisting && <Icon name="plus" size={12} />}
            {(onlyExisting ? m.chooseExisting : m.newCard)(table)}
        </button>
    );
}
