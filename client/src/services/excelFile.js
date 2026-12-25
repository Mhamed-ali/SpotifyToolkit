/**
 * Writes tables to an .xlsx file. This holds the Excel library, so import it only when it is needed.
 *
 * A table is `{ name, columns: [{ label, width }], rows }`. A cell is null, a text, a number or
 * `{ value, format, url, table }`: a date needs a `format`, `url` links to a page, and `table` to another
 * table by its name.
 */
import writeExcelFile from 'write-excel-file/universal-single-thread';
import { getCellAddress, insertElementMarkupAccordingToOrderOfSiblings, sanitizeAttributeValue } from 'write-excel-file/utility';

const FONT = { fontFamily: 'Calibri', fontSize: 11 };
const HEADER_STYLE = { fontWeight: 'bold', textColor: '#FFFFFF', backgroundColor: '#14532D', alignVertical: 'center', height: 22 };
const LINK_COLOR = '#0B6B34';
const RELATIONSHIP = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink';

// Excel calls a file with more links on one sheet damaged
const MAX_LINKS = 65530;
const NARROWEST = 6;
const WIDEST = 46;
// The button of the filter covers the end of a heading
const FILTER_BUTTON = 4;

const linkId = (i) => `rIdLink${i + 1}`;

/** The library has no links of its own. The sheet says where they are, and its .rels file where they go. */
const LINKS = {
    files: {
        transform: {
            'xl/worksheets/sheet{id}.xml': {
                transform: (xml, { links }) => {
                    if (links.length === 0) return xml;
                    const places = links.map(({ address, url, table }, i) => (url
                        ? `<hyperlink ref="${address}" r:id="${linkId(i)}"/>`
                        : `<hyperlink ref="${address}" location="${sanitizeAttributeValue(`'${table.replaceAll("'", "''")}'!A1`)}"/>`));
                    return insertElementMarkupAccordingToOrderOfSiblings(
                        xml, 'xl/worksheets/sheet{id}.xml', 'worksheet', `<hyperlinks>${places.join('')}</hyperlinks>`
                    );
                }
            },
            'xl/worksheets/_rels/sheet{id}.xml.rels': {
                insert: ({ links }) => links.map(({ url }, i) => (url
                    ? `<Relationship Id="${linkId(i)}" Type="${RELATIONSHIP}" Target="${sanitizeAttributeValue(url)}" TargetMode="External"/>`
                    : '')).join('')
            }
        }
    }
};

// Without this, an Arabic title would be at the other end of its cell, and a number against the next column
const alignmentOf = (value) => (typeof value === 'number' ? { align: 'right', indent: 1 } : { align: 'left' });

const toCell = (cell) => {
    if (cell === null) return null;
    const { value, format, url, table } = typeof cell === 'object' ? cell : { value: cell };
    return {
        value,
        ...alignmentOf(value),
        ...(format && { format }),
        ...((url || table) && { textColor: LINK_COLOR })
    };
};

const fitWidth = ({ label }, cells) => cells.reduce(
    (width, cell) => (typeof cell?.value === 'string' ? Math.max(width, Math.min(WIDEST, cell.value.length + 2)) : width),
    Math.max(NARROWEST, label.length + FILTER_BUTTON)
);

const toSheet = ({ name, columns, rows }) => {
    const cells = rows.map(row => row.map(toCell));
    const links = rows.flatMap((row, r) => row.flatMap((cell, c) => (cell?.url || cell?.table
        ? [{ address: getCellAddress(r + 1, c), url: cell.url, table: cell.table }]
        : [])));
    return {
        sheet: name,
        data: [columns.map(({ label }) => ({ value: label, ...HEADER_STYLE })), ...cells],
        columns: columns.map((column, c) => ({ width: column.width ?? fitWidth(column, cells.map(row => row[c])) })),
        stickyRowsCount: 1,
        autoFilter: { from: { row: 1, column: 1 }, to: { row: rows.length + 1, column: columns.length } },
        links: links.slice(0, MAX_LINKS)
    };
};

/** Resolves to a Blob. The names of the tables must be allowed for sheets, see `nameSheets`. */
export const createExcelFile = (tables) => writeExcelFile(tables.map(toSheet), { ...FONT, features: [LINKS] }).toBlob();
