export default function CopyHelp({
  excel,
  word,
  warning,
  unit,
  empty,
}: {
  excel: boolean;
  word: boolean;
  warning: string;
  unit: string;
  empty: boolean;
}) {
  return (
    <>
      <p>
        {excel ? (
          'Edit ordinary text or raw numbers, including date serials. Formulas, rich text and charts are kept. Recalculate formulas in Excel before using results.'
        ) : word ? (
          'Edit one text style at a time. Tables, pictures and layout stay in the copy. Longer text may change pagination. Fields and protected controls are excluded.'
        ) : (
          <>
            Edit text in its original formatting runs. Each box keeps its own style. Longer text may
            wrap or overflow in PowerPoint. Graphics, effects and other objects stay in the file and
            are not previewed here.
          </>
        )}
      </p>
      {empty && (
        <p>{warning || 'No editable entries in this ' + unit + '. It will be copied unchanged.'}</p>
      )}
    </>
  );
}
