import { readDoc, readProps } from './component-info';
import type { PropMetaEntry } from './registry';

type InfoPanelProps = {
    name: string;
    path: string;
    source: string;
    meta: Record<string, PropMetaEntry>;
    showProps: boolean;
};

export const InfoPanel = (props: InfoPanelProps) => {
    const doc = readDoc(props.source);
    const propInfos = props.showProps ? readProps(props.source, props.name, props.meta) : [];

    return (
        <aside className="dev-info">
            <section>
                <h2>File</h2>
                <div className="dev-code">{props.path}</div>
                {doc.labels.length > 0 ? (
                    <div style={{ marginTop: 6 }}>
                        {doc.labels.map((label) => (
                            <span key={label} className="dev-flag">
                                {label}
                            </span>
                        ))}
                    </div>
                ) : null}
            </section>

            {doc.description ? (
                <section>
                    <h2>Description</h2>
                    <div className="dev-doc">{doc.description}</div>
                </section>
            ) : null}

            {propInfos.length > 0 ? (
                <section>
                    <h2>Props</h2>
                    <table className="dev-table">
                        <thead>
                            <tr>
                                <th>Name</th>
                                <th>Type</th>
                                <th>Inspector</th>
                            </tr>
                        </thead>
                        <tbody>
                            {propInfos.map((prop) => (
                                <tr key={prop.name}>
                                    <td className="dev-code">
                                        {prop.name}
                                        {prop.optional ? '?' : ''}
                                    </td>
                                    <td className="dev-code">{prop.type}</td>
                                    <td>
                                        {prop.label ? (
                                            <span className="dev-flag">{prop.label}</span>
                                        ) : null}
                                        {prop.hideable ? <span className="dev-flag">hideable</span> : null}
                                        {prop.hidden ? <span className="dev-flag">hidden</span> : null}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </section>
            ) : null}

            <section>
                <h2>Source</h2>
                <pre className="dev-source">{props.source}</pre>
            </section>
        </aside>
    );
};
